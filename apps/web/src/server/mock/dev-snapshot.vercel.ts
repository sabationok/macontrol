import 'server-only';
import { REDIS_KEY_PREFIX, STORE_STAGE_PREFIX, STORE_UI_KEYS, type StoreExecResult } from '@macontrol/contracts';
import { DEFAULT_SNAPSHOT_INTERVAL, isSnapshotInterval, type SnapshotInterval, type SnapshotSettings } from '@/mocks/preview-snapshot-config';
import { upstashStore } from '../store/store-redis.vercel';
import { storeService } from '../store/store-service.vercel';

/**
 * Знімок інтерфейсу dev для stage preview (owner, 2026-12-06: «додай і те, що є у деві»). Preview не має свого сервера,
 * тож справжні сторінки бере як копію з префікса dev під `macontrol:mock:preview:snapshot:`.
 *
 * Копія освіжається сама раз на інтервал (1, 5 або 10 хв, секція «Прев'ю» на «Налаштуваннях»; owner, 2026-12-07) або
 * одразу кнопкою «Оновити». На кожен ключ — маркер свіжості з TTL інтервалу, поставлений через NX: ключ перечитує з dev
 * лише той запит, що поставив маркер, решта бере копію. «Оновити» піднімає епоху в імені маркерів, тож усі старі маркери
 * більше не діють. Ключ, якого в dev немає, лишає останню копію (живе ще годину). Пульс агента не копіюється (живого
 * сервера в preview немає). Писати в префікс dev preview не може.
 */
const SNAPSHOT_TTL_SECONDS = 3600;
const ROOT = `${REDIS_KEY_PREFIX}mock:preview:`;
const key = (uiKey: string) => `${ROOT}snapshot:${uiKey}`;
const freshKey = (uiKey: string, epoch: number) => `${ROOT}snapshot-fresh:${epoch}:${uiKey}`;
const CONFIG_KEY = `${ROOT}snapshot-config`;

interface SnapshotConfig extends SnapshotSettings {
  epoch: number;
}

const resultOf = (reply: StoreExecResult | undefined) => (reply && 'result' in reply ? reply.result : null);

export const SNAPSHOT_PREFIX = 'preview-snapshot';

async function readConfig(): Promise<SnapshotConfig> {
  const raw = await upstashStore.command<string | null>(['GET', CONFIG_KEY]);
  const parsed = raw ? (JSON.parse(raw) as Partial<SnapshotConfig>) : {};
  return {
    intervalMinutes: isSnapshotInterval(parsed.intervalMinutes) ? parsed.intervalMinutes : DEFAULT_SNAPSHOT_INTERVAL,
    refreshedAt: typeof parsed.refreshedAt === 'number' ? parsed.refreshedAt : null,
    epoch: typeof parsed.epoch === 'number' ? parsed.epoch : 0,
  };
}

async function writeConfig(config: SnapshotConfig): Promise<SnapshotSettings> {
  await upstashStore.command(['SET', CONFIG_KEY, JSON.stringify(config)]);
  return { intervalMinutes: config.intervalMinutes, refreshedAt: config.refreshedAt };
}

export async function readSnapshotSettings(): Promise<SnapshotSettings> {
  const { intervalMinutes, refreshedAt } = await readConfig();
  return { intervalMinutes, refreshedAt };
}

export async function setSnapshotInterval(intervalMinutes: SnapshotInterval): Promise<SnapshotSettings> {
  return writeConfig({ ...(await readConfig()), intervalMinutes });
}

/** Наступне читання кожного ключа піде в dev. */
export async function refreshSnapshotNow(): Promise<SnapshotSettings> {
  const config = await readConfig();
  return writeConfig({ ...config, epoch: config.epoch + 1, refreshedAt: Date.now() });
}

export async function readDevSnapshot(keys: string[]): Promise<(string | null)[]> {
  if (!upstashStore.isConfigured) return keys.map(() => null);
  const { intervalMinutes, epoch } = await readConfig();
  const wanted = keys.filter((k) => k !== STORE_UI_KEYS.alive);
  const replies = await upstashStore.pipeline(
    wanted.flatMap((k) => [
      ['GET', key(k)],
      ['SET', freshKey(k, epoch), '1', 'EX', intervalMinutes * 60, 'NX'],
    ]),
  );
  const cached = new Map(wanted.map((k, i) => [k, (resultOf(replies[i * 2]) as string | null) ?? null]));
  // Освіжає той, хто поставив маркер; ключ без копії читається з dev завжди.
  const stale = wanted.filter((k, i) => cached.get(k) === null || resultOf(replies[i * 2 + 1]) === 'OK');
  if (stale.length > 0) {
    const fresh = (await storeService.readOwn(STORE_STAGE_PREFIX.dev, stale)) ?? stale.map(() => null);
    const updates = stale.flatMap((k, i) => (fresh[i] ? [[k, fresh[i]] as const] : []));
    if (updates.length > 0) await upstashStore.pipeline(updates.map(([k, v]) => ['SET', key(k), v, 'EX', SNAPSHOT_TTL_SECONDS]));
    for (const [k, v] of updates) cached.set(k, v);
  }
  return keys.map((k) => cached.get(k) ?? null);
}
