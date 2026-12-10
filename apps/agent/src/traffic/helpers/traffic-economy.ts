import type { TrafficEconomyWhen } from '../constants/traffic-settings';

/**
 * Чи економ-режим зараз діє: вимикач увімкнено і або «Завжди» / «Лише вручну» (тоді вимикач і є ручним керуванням),
 * або «На дорогих мережах» і мережа дорога.
 */
export function trafficEconomyActive(enabled: boolean, when: TrafficEconomyWhen, costly: boolean | null): boolean {
  if (!enabled) return false;
  return when === 'expensive' ? costly === true : true;
}
