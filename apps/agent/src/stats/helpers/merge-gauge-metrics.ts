import type { StatMetrics } from '@macontrol/contracts';

export interface StatGaugeSummary {
  n: number;
  sum: number;
  min?: number;
  max?: number;
  last?: number;
  lastAt?: string;
}

type Cell = StatMetrics[string];

export function gaugeSummary(cell: Cell): StatGaugeSummary {
  return {
    n: cell.n ?? 0, sum: cell.sum ?? 0,
    min: cell.min, max: cell.max, last: cell.last,
    lastAt: cell.lastAt === undefined ? undefined : new Date(cell.lastAt).toISOString(),
  };
}

export function gaugeCell(sample: StatGaugeSummary): Cell {
  const cell: Cell = { n: sample.n, sum: sample.sum };
  if (sample.min !== undefined) cell.min = sample.min;
  if (sample.max !== undefined) cell.max = sample.max;
  if (sample.lastAt !== undefined && sample.last !== undefined) {
    cell.last = sample.last;
    cell.lastAt = Date.parse(sample.lastAt);
  }
  return cell;
}

export function mergeGaugeMetrics(a: StatGaugeSummary, b: StatGaugeSummary): StatGaugeSummary {
  // For simultaneous samples use the larger reading as a stable tie-break.
  const latest = b.lastAt && (!a.lastAt || b.lastAt > a.lastAt ||
    (b.lastAt === a.lastAt && b.last! > a.last!)) ? b : a;
  return {
    n: a.n + b.n, sum: a.sum + b.sum,
    min: a.min === undefined ? b.min : b.min === undefined ? a.min : Math.min(a.min, b.min),
    max: a.max === undefined ? b.max : b.max === undefined ? a.max : Math.max(a.max, b.max),
    last: latest.last, lastAt: latest.lastAt,
  };
}
