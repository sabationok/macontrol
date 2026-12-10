import { MEMORY_TREND_MIN_BYTES, MEMORY_TREND_RATIO } from '../constants/memory';

/** Замір однієї програми в часі (мс, байти). */
export interface AppPoint {
  at: number;
  bytes: number;
}

export type AppTrend = 'up' | 'down' | 'flat';

/** Росте, меншає чи стабільно: перший замір у вікні проти останнього. Замало замірів — стабільно. */
export function appTrend(points: AppPoint[]): AppTrend {
  if (points.length < 2) return 'flat';
  const first = points[0].bytes;
  const last = points[points.length - 1].bytes;
  const delta = last - first;
  if (Math.abs(delta) < MEMORY_TREND_MIN_BYTES || Math.abs(delta) < first * MEMORY_TREND_RATIO) return 'flat';
  return delta > 0 ? 'up' : 'down';
}
