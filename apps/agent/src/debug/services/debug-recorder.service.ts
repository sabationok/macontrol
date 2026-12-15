import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Subject } from 'rxjs';
import {
  DEBUG_CLEANUP_EVERY_MS,
  DEBUG_FLUSH_EVERY_MS,
  DEBUG_LIVE_PAYLOAD_BYTES,
  DEBUG_LIVE_RECORDS,
  DEBUG_PAYLOAD_MAX_BYTES,
  DEBUG_RECORDS_PER_SESSION,
  DEBUG_RETENTION_MS,
} from '../constants/debug';
import { DebugRecordInputDto } from '../dto/debug-record-input.dto';
import type { DebugRecordEntity } from '../entities/debug-record.entity';
import { capPayload, parseJsonText } from '../helpers/cap-payload';
import { redactValue } from '../helpers/redact';
import { DebugRecordsRepository } from '../repositories/debug-records.repository';
import { DebugSessionsService } from './debug-sessions.service';

/** Запис у памʼяті для сторінки «Події»: без БД, payload обрізаний до кількох KB. */
export type DebugLiveRecord = Omit<DebugRecordEntity, 'id' | 'payload' | 'truncatedAt'> & { seq: number; payload: unknown; truncated: boolean };

/**
 * Єдиний журнал Debug. Рекордери каналів кличуть `record`; без діючої сесії для клієнта це одна перевірка і вихід.
 * Запис: редагування секретів → обрізання до 32 KB → черга, яку раз на секунду пишемо в БД одним `createMany`.
 * Помилка запису не валить запит. Чистка старших за 7 днів — раз на годину.
 */
@Injectable()
export class DebugRecorderService implements OnModuleInit, OnModuleDestroy {
  private readonly _logger = new Logger(DebugRecorderService.name);
  /** Нові записи в памʼяті: стейт «Подій» перераховується (не частіше за скидання черги). */
  readonly recorded$ = new Subject<void>();
  private _queue: Partial<DebugRecordEntity>[] = [];
  private _recent: DebugLiveRecord[] = [];
  private _seq = 0;
  private _dirty = false;
  private readonly _counts = new Map<number, number>();
  private _flushTimer?: NodeJS.Timeout;
  private _cleanupTimer?: NodeJS.Timeout;

  constructor(
    private readonly _sessions: DebugSessionsService,
    private readonly _repo: DebugRecordsRepository,
  ) {}

  onModuleInit() {
    this._flushTimer = setInterval(() => this._flush(), DEBUG_FLUSH_EVERY_MS).unref();
    this._cleanupTimer = setInterval(() => this._cleanup(), DEBUG_CLEANUP_EVERY_MS).unref();
    this._cleanup();
  }

  onModuleDestroy() {
    clearInterval(this._flushTimer);
    clearInterval(this._cleanupTimer);
    this._flush();
  }

  /** Чи пише журнал зараз цього клієнта: рекордер перевіряє це до того, як щось серіалізувати. */
  isOn(client: DebugRecordInputDto['client']): boolean {
    return !!this._sessions.sessionFor(client);
  }

  /** Останні записи для сторінки «Події», новіші першими. */
  get recent(): readonly DebugLiveRecord[] {
    return this._recent;
  }

  /** Очистити список «Подій» на сервері (записи в БД лишаються до чистки). */
  clearRecent() {
    this._recent = [];
    this.recorded$.next();
  }

  record(input: DebugRecordInputDto) {
    const session = this._sessions.sessionFor(input.client);
    if (!session) return;
    try {
      const count = this._counts.get(session.id) ?? this._repo.count({ sessionId: session.id });
      if (count >= DEBUG_RECORDS_PER_SESSION) return;
      this._counts.set(session.id, count + 1);
      const clean = input.omitPayload ? undefined : redactValue(parseJsonText(input.payload));
      const { payload, size, truncated } = capPayload(clean, DEBUG_PAYLOAD_MAX_BYTES);
      const at = new Date().toISOString();
      const entry: Partial<DebugRecordEntity> = {
        sessionId: session.id,
        at,
        client: input.client,
        direction: input.direction,
        channel: input.channel,
        kind: input.kind,
        name: input.name.slice(0, 200),
        correlationId: input.correlationId ?? null,
        status: input.status ?? null,
        durationMs: input.durationMs ?? null,
        size: input.omitPayload ? null : size,
        payload,
        truncatedAt: truncated ? at : null,
      };
      this._queue.push(entry);
      const preview = capPayload(payload, DEBUG_LIVE_PAYLOAD_BYTES);
      this._recent.unshift({
        ...(entry as DebugRecordEntity),
        seq: ++this._seq,
        payload: preview.payload,
        truncated: truncated || preview.truncated,
      });
      if (this._recent.length > DEBUG_LIVE_RECORDS) this._recent.length = DEBUG_LIVE_RECORDS;
      this._dirty = true;
    } catch (error) {
      this._logger.warn(`debug record failed: ${(error as Error).message}`);
    }
  }

  private _flush() {
    if (this._dirty) {
      this._dirty = false;
      this.recorded$.next();
    }
    if (this._queue.length === 0) return;
    const batch = this._queue;
    this._queue = [];
    try {
      this._repo.createMany(batch);
    } catch (error) {
      this._logger.warn(`debug flush failed (${batch.length} records dropped): ${(error as Error).message}`);
    }
  }

  private _cleanup() {
    try {
      this._repo.delete({ atBefore: new Date(Date.now() - DEBUG_RETENTION_MS).toISOString() });
      this._counts.clear();
    } catch (error) {
      this._logger.warn(`debug cleanup failed: ${(error as Error).message}`);
    }
  }
}
