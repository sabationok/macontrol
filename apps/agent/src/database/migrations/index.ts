import type { MigrationEntry } from '@my-nestjs-kit/sqlite';
import { baselineMigration } from './2026-11-23-001-baseline.migration';
import { relaySourceMigration } from './2026-11-23-002-relay-source.migration';
import { devicesViaMigration } from './2026-11-23-003-devices-via.migration';
import { proxyIdsMigration } from './2026-11-23-004-proxy-ids.migration';
import { webhookMetricsMigration } from './2026-11-23-005-webhook-metrics.migration';
import { botMetricsMigration } from './2026-11-23-006-bot-metrics.migration';
import { remoteAccessMigration } from './2026-11-23-007-remote-access.migration';
import { groupsMigration } from './2026-11-25-008-groups.migration';
import { groupsLiveUniqueMigration } from './2026-11-25-009-groups-live-unique.migration';
import { webLoginFailuresMigration } from './2026-11-27-010-web-login-failures.migration';
import { proximityLocksMigration } from './2026-11-30-011-proximity-locks.migration';
import { trafficAppLimitsMigration } from './2026-12-07-012-traffic-app-limits.migration';
import { memoryEventsMigration } from './2026-12-07-013-memory-events.migration';
import { keepersMigration } from './2026-12-07-014-keepers.migration';
import { splitMetricsTrackingMigration } from './2026-12-07-015-split-metrics-tracking.migration';
import { networksMigration } from './2026-12-08-016-networks.migration';
import { networkTrustMigration } from './2026-12-08-017-network-trust.migration';
import { networkCostMigration } from './2026-12-08-018-network-cost.migration';
import { devicePublicKeyMigration } from './2026-12-15-036-device-public-key.migration';
import { webClientsMigration } from './2026-12-15-037-web-clients.migration';

/**
 * Усі міграції агента. Нова зміна схеми — новий файл `<yyyy-mm-dd>-<nnn>-<what>.migration.ts` тут і рядок у списку;
 * виконані міграції не редагуються. Порядок виконання — за іменем.
 */
export const DATABASE_MIGRATIONS: MigrationEntry[] = [
  baselineMigration,
  relaySourceMigration,
  devicesViaMigration,
  proxyIdsMigration,
  webhookMetricsMigration,
  botMetricsMigration,
  remoteAccessMigration,
  groupsMigration,
  groupsLiveUniqueMigration,
  webLoginFailuresMigration,
  proximityLocksMigration,
  trafficAppLimitsMigration,
  memoryEventsMigration,
  keepersMigration,
  splitMetricsTrackingMigration,
  networksMigration,
  networkTrustMigration,
  networkCostMigration,
  devicePublicKeyMigration,
  webClientsMigration,
];
