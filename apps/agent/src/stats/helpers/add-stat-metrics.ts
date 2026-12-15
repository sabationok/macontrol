import { statKind } from '../constants/stat-kinds';
import { gaugeCell, gaugeSummary, mergeGaugeMetrics } from './merge-gauge-metrics';
import type { StatMetrics } from '@macontrol/contracts';

/** target += delta, по клітинках. Змінює target. */
export function addStatMetrics(namespace: string, target: StatMetrics, delta: StatMetrics): StatMetrics {
  const kind = statKind(namespace);
  for (const [value, statuses] of Object.entries(delta)) {
    const cell = (target[value] ??= {});
    if (kind === 'gauge') {
      target[value] = gaugeCell(mergeGaugeMetrics(gaugeSummary(cell), gaugeSummary(statuses)));
      continue;
    }
    for (const [status, count] of Object.entries(statuses)) cell[status] = (cell[status] ?? 0) + count;
  }
  return target;
}
