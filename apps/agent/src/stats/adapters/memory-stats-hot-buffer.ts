import type { StatMetrics } from '@macontrol/contracts';
import { addStatMetrics } from '../helpers/add-stat-metrics';
import type { StatsHotBuffer } from '../ports/stats-ports';
import type { StatBucket } from '../types/stat-bucket.types';

/** Гарячий буфер у пам'яті процесу (за замовчуванням). Не переживає перезапуск: до 60 с дельт можуть втратитися. */
export class MemoryStatsHotBuffer implements StatsHotBuffer {
  private _pending = new Map<string, StatBucket>();

  get pending(): ReadonlyMap<string, StatBucket> {
    return this._pending;
  }

  add(key: string, bucket: Omit<StatBucket, 'metrics'>, delta: StatMetrics) {
    const current = this._pending.get(key) ?? { ...bucket, metrics: {} };
    addStatMetrics(bucket.namespace, current.metrics, delta);
    this._pending.set(key, current);
  }

  take(): Map<string, StatBucket> {
    const taken = this._pending;
    this._pending = new Map();
    return taken;
  }

  restore(taken: Map<string, StatBucket>) {
    for (const [key, bucket] of taken) {
      const current = this._pending.get(key);
      addStatMetrics(bucket.namespace, bucket.metrics, current?.metrics ?? {});
      this._pending.set(key, bucket);
    }
  }

  async settle(): Promise<void> {}

  async recover(): Promise<void> {}

  async close(): Promise<void> {}
}
