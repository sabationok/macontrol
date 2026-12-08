import { Global, Module } from '@nestjs/common';
import { AGENT_CONFIG, type AgentConfig } from '../config/agent-config';
import { MemoryStatsHotBuffer } from './adapters/memory-stats-hot-buffer';
import { RedisStatsHotBuffer } from './adapters/redis-stats-hot-buffer';
import { SqliteStatsSnapshotStore } from './adapters/sqlite-stats-snapshot-store';
import { MetricSnapshotsRepository } from './repositories/metric-snapshots.repository';
import { STATS_HOT_BUFFER, STATS_SNAPSHOT_STORE, type StatsHotBuffer } from './ports/stats-ports';
import { StatsScheduler, StatsService } from './services/stats';

/**
 * Статистика (скіл nestjs-stats): namespace-и визначає модуль, що пише. Глобальний: пишуть різні модулі.
 * Гарячий буфер за `MACONTROL_STATS_HOT_BUFFER`: `memory` (за замовчуванням) або `redis` (журнал дельт у Redis).
 */
@Global()
@Module({
  providers: [
    MetricSnapshotsRepository,
    { provide: STATS_SNAPSHOT_STORE, useClass: SqliteStatsSnapshotStore },
    {
      provide: STATS_HOT_BUFFER,
      inject: [AGENT_CONFIG],
      useFactory: (config: AgentConfig): StatsHotBuffer =>
        config.statsHotBuffer === 'redis' ? new RedisStatsHotBuffer({ url: config.statsRedisUrl, prefix: config.statsRedisPrefix }) : new MemoryStatsHotBuffer(),
    },
    StatsService,
    StatsScheduler,
  ],
  exports: [StatsService],
})
export class StatsModule {}
