import { Logger } from '@nestjs/common';
import type { StatGranularity, StatMetrics, StatSeriesRef } from '@macontrol/contracts';
import Redis from 'ioredis';
import { statKind } from '../constants/stat-kinds';
import { statBucketKey } from '../helpers/stat-bucket-key';
import type { StatsHotBuffer } from '../ports/stats-ports';
import type { StatBucket } from '../types/stat-bucket.types';
import { MemoryStatsHotBuffer } from './memory-stats-hot-buffer';

/** Розділювач у полі хеша: значення і статус. Сегменти з ним не приходять (нормалізація ключів). */
const SEP = '\u001F';
/** Поле метаданих бакета в його хеші; клітинки завжди містять SEP, тож колізій немає. */
const META = '_meta';
/** Порогу «0»: HINCRBYFLOAT з дробовими значеннями може лишати залишок ~1e-12. */
const EPS = 1e-9;
const WARN_EVERY_MS = 30_000;

/**
 * Зменшує клітинки на записану суму; порожній бакет (лише meta) видаляє разом з індексом відкритих бакетів.
 * KEYS[1] — хеш бакета, KEYS[2] — набір відкритих бакетів. ARGV[1] — ім'я хеша в наборі, далі пари поле, дельта.
 */
const SETTLE_LUA = `
for i = 2, #ARGV, 2 do
  if ARGV[i + 1] == '' then
    redis.call('HDEL', KEYS[1], ARGV[i])
  else
    local v = redis.call('HINCRBYFLOAT', KEYS[1], ARGV[i], tostring(-tonumber(ARGV[i + 1])))
    if math.abs(tonumber(v)) < ${EPS} then redis.call('HDEL', KEYS[1], ARGV[i]) end
  end
end
local cells = redis.call('HLEN', KEYS[1])
if redis.call('HEXISTS', KEYS[1], '${META}') == 1 then cells = cells - 1 end
if cells <= 0 then
  redis.call('DEL', KEYS[1])
  redis.call('SREM', KEYS[2], ARGV[1])
end
return 1
`;

export interface RedisStatsHotBufferOptions {
  url: string;
  /** Префікс ключів агента (`<app>:` за конвенцією local-infra), щоб не зачепити чужі ключі на спільному Redis. */
  prefix: string;
}

/**
 * Гарячий буфер з журналом у Redis: лічильники додаються, заміри копіюються з памʼяті, читання лишаються
 * з пам'яті. Після успішного запису в SQLite журнал очищається (settle). Після перезапуску незаписане
 * піднімається з журналу (recover) — так зникає втрата до 60 с дельт.
 *
 * Межі: один writer-процес; якщо збій станеться між commit у SQLite і settle, ті дельти порахуються вдруге.
 * Це at-least-once на межі, а не повне exactly-once; вікно — один виклик Redis.
 */
export class RedisStatsHotBuffer implements StatsHotBuffer {
  private readonly _logger = new Logger(RedisStatsHotBuffer.name);
  private readonly _memory = new MemoryStatsHotBuffer();
  private readonly _redis: Redis;
  private readonly _openKey: string;
  private _lastWarnAt = 0;

  constructor(private readonly _options: RedisStatsHotBufferOptions) {
    this._openKey = `${_options.prefix}:stats:open`;
    // Dedicated клієнт: без offline queue, щоб збій Redis не ніс накопичені команди в пам'яті без ліміту.
    this._redis = new Redis(_options.url, { enableOfflineQueue: false, maxRetriesPerRequest: 1 });
    this._redis.on('error', (error: Error) => this._warn(`redis: ${error.message}`));
  }

  get pending(): ReadonlyMap<string, StatBucket> {
    return this._memory.pending;
  }

  add(key: string, bucket: Omit<StatBucket, 'metrics'>, delta: StatMetrics) {
    this._memory.add(key, bucket, delta);
    this._journal(key, bucket, delta);
  }

  take(): Map<string, StatBucket> {
    return this._memory.take();
  }

  restore(taken: Map<string, StatBucket>) {
    // Журнал не чіпаємо: дельти там лишаються до успішного settle, тож відкат пам'яті не дублює їх.
    this._memory.restore(taken);
  }

  async settle(taken: Map<string, StatBucket>): Promise<void> {
    if (!taken.size) return;
    const pipeline = this._redis.pipeline();
    for (const [key, bucket] of taken) {
      const hashKey = this._hashKey(key);
      const gauge = statKind(bucket.namespace) === 'gauge';
      const args: string[] = [hashKey];
      for (const [value, statuses] of Object.entries(bucket.metrics)) {
        for (const [status, count] of Object.entries(statuses)) args.push(value + SEP + status, gauge ? '' : String(count));
      }
      pipeline.eval(SETTLE_LUA, 2, hashKey, this._openKey, ...args);
    }
    const results = await pipeline.exec();
    const failed = results?.find(([error]) => error);
    if (failed?.[0]) throw failed[0];
  }

  async recover(): Promise<void> {
    await this._ready();
    const hashKeys = await this._redis.smembers(this._openKey);
    for (const hashKey of hashKeys) {
      const fields = await this._redis.hgetall(hashKey);
      const meta = fields[META];
      if (!meta) continue;
      const parsed = JSON.parse(meta) as Omit<StatBucket, 'periodStart' | 'metrics'> & { periodStart: string };
      const series: StatSeriesRef = {
        namespace: parsed.namespace,
        subjectType: parsed.subjectType,
        subjectId: parsed.subjectId ?? null,
        seriesKey: parsed.seriesKey,
      };
      const bucket = { ...series, granularity: parsed.granularity as StatGranularity, periodStart: new Date(parsed.periodStart) };
      const delta: StatMetrics = {};
      for (const [field, count] of Object.entries(fields)) {
        if (field === META) continue;
        const [value, status] = field.split(SEP);
        if (value === undefined || status === undefined) continue;
        (delta[value] ??= {})[status] = Number(count);
      }
      this._memory.add(statBucketKey(series, bucket.granularity, bucket.periodStart), bucket, delta);
    }
  }

  async close(): Promise<void> {
    if (this._redis.status === 'end') return;
    try {
      await this._redis.quit();
    } catch {
      this._redis.disconnect();
    }
  }

  private _hashKey(key: string): string {
    return `${this._options.prefix}:stats:b:${key}`;
  }

  /** Старт: команди з offline queue вимкнено, тож чекаємо з'єднання, інакше підняття з журналу мовчки пропуститься. */
  private async _ready(timeoutMs = 5_000): Promise<void> {
    if (this._redis.status === 'ready') return;
    await new Promise<void>((resolve, reject) => {
      const onReady = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        this._redis.off('ready', onReady);
        reject(new Error(`redis not ready in ${timeoutMs} ms`));
      }, timeoutMs);
      this._redis.once('ready', onReady);
    });
  }

  /** Журнал — не гарячий шлях: помилка не піднімається вгору, лише попередження (не частіше ніж раз на 30 с). */
  private _journal(key: string, bucket: Omit<StatBucket, 'metrics'>, delta: StatMetrics) {
    const hashKey = this._hashKey(key);
    const pipeline = this._redis.pipeline();
    pipeline.hsetnx(hashKey, META, JSON.stringify(bucket));
    pipeline.sadd(this._openKey, hashKey);
    const gauge = statKind(bucket.namespace) === 'gauge';
    const metrics = gauge ? this.pending.get(key)!.metrics : delta;
    for (const value of Object.keys(delta)) {
      for (const [status, count] of Object.entries(metrics[value])) {
        // One writer queues settle synchronously before the next batch. Only
        // additive fields can be subtracted. Gauge fields mirror the merged batch.
        const field = value + SEP + status;
        if (gauge) pipeline.hset(hashKey, field, count);
        else pipeline.hincrbyfloat(hashKey, field, count);
      }
    }
    pipeline.exec().catch((error: Error) => this._warn(`journal write skipped: ${error.message}`));
  }

  private _warn(message: string) {
    const now = Date.now();
    if (now - this._lastWarnAt < WARN_EVERY_MS) return;
    this._lastWarnAt = now;
    this._logger.warn(`stats hot buffer (redis): ${message}`);
  }
}
