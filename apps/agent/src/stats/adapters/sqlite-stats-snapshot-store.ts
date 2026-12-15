import { statKind } from '../constants/stat-kinds';
import { Injectable } from '@nestjs/common';
import type { StatGranularity } from '@macontrol/contracts';
import { MetricSnapshotsRepository } from '../repositories/metric-snapshots.repository';
import type { StatsSnapshotStore } from '../ports/stats-ports';
import type { StatCellRow, StatSeriesCellRow } from '../types/stat-cell.types';
import type { StatBucket, StatFilter, StatGaugeSnapshot } from '../types/stat-bucket.types';

/** Сховище підсумків у SQLite (metric_snapshots). Тонкий міст до репозиторію: SQL лишається в репозиторії. */
@Injectable()
export class SqliteStatsSnapshotStore implements StatsSnapshotStore {
  constructor(private readonly _repo: MetricSnapshotsRepository) {}

  addBatch(buckets: StatBucket[], at: string) {
    this._repo.addBatch(buckets, at);
  }

  gaugeSnapshots(filter: StatFilter): StatGaugeSnapshot[] {
    statKind(filter.namespace, 'gauge');
    return this._repo.findMany(filter, { select: ['periodStart', 'metrics'] });
  }

  sumCells(filter: StatFilter): StatCellRow[] {
    return this._repo.sumCells(filter);
  }

  sumSeries(filter: StatFilter): StatSeriesCellRow[] {
    return this._repo.sumSeries(filter);
  }

  exists(filter: { namespace: string }): boolean {
    return this._repo.exists(filter);
  }

  delete(query: { granularity: StatGranularity; to: Date }) {
    this._repo.delete(query);
  }
}
