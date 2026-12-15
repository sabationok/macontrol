import type { StatGranularity, StatMetrics } from '@macontrol/contracts';
import type { StatCellRow, StatSeriesCellRow } from '../types/stat-cell.types';
import type { StatBucket, StatFilter, StatGaugeSnapshot } from '../types/stat-bucket.types';

/** DI-токени портів статистики. Адаптер вибирає модуль за конфігом (`MACONTROL_STATS_HOT_BUFFER`). */
export const STATS_HOT_BUFFER = Symbol('STATS_HOT_BUFFER');
export const STATS_SNAPSHOT_STORE = Symbol('STATS_SNAPSHOT_STORE');

/**
 * Гарячий буфер: дельти між flush-ами. Читання (`pending`) завжди синхронне з пам'яті процесу,
 * тож графіки й totals не залежать від адаптера. Адаптер може лише дублювати дельти в durable-журнал.
 */
export interface StatsHotBuffer {
  /** Додає дельту до бакета. Гарячий шлях: синхронно, ніколи не кидає. */
  add(key: string, bucket: Omit<StatBucket, 'metrics'>, delta: StatMetrics): void;
  /** Ще не записані бакети за ключем. */
  readonly pending: ReadonlyMap<string, StatBucket>;
  /** Знімок для запису; буфер очищається. */
  take(): Map<string, StatBucket>;
  /** Повернути знімок після невдалого запису в snapshot store. */
  restore(taken: Map<string, StatBucket>): void;
  /** Після успішного запису прибрати записане з журналу. Помилка тут не відкочує запис. */
  settle(taken: Map<string, StatBucket>): Promise<void>;
  /** Підняти незаписане з попереднього запуску (лише адаптери з журналом). */
  recover(): Promise<void>;
  close(): Promise<void>;
}

/** Сховище підсумків (metric_snapshots). Зараз — SQLite; Postgres додається окремим адаптером. */
export interface StatsSnapshotStore {
  /** Додає дельти до бакетів однією транзакцією (додавання, не заміна). */
  addBatch(buckets: StatBucket[], at: string): void;
  /** Читаємо окремі знімки, щоб зберегти екстремуми й час кожної серії. */
  gaugeSnapshots(filter: StatFilter): StatGaugeSnapshot[];
  /** Клітинки value × status за бакетами. */
  sumCells(filter: StatFilter): StatCellRow[];
  /** Клітинки з розрізом по серіях. */
  sumSeries(filter: StatFilter): StatSeriesCellRow[];
  exists(filter: { namespace: string }): boolean;
  delete(query: { granularity: StatGranularity; to: Date }): void;
}
