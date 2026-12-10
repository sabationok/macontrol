import type { MemoryPressure } from '../types/memory-sample.types';

const RANK: Record<MemoryPressure, number> = { normal: 0, yellow: 1, red: 2 };

export const PRESSURE_LABEL: Record<MemoryPressure, string> = { normal: 'норма', yellow: 'жовтий', red: 'червоний' };
/** «після 25 хв жовтого». */
export const PRESSURE_GENITIVE: Record<MemoryPressure, string> = { normal: 'норми', yellow: 'жовтого', red: 'червоного' };

export function pressureRank(pressure: MemoryPressure): number {
  return RANK[pressure];
}
