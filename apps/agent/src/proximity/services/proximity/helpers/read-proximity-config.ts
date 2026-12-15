import type { SettingValue } from '@macontrol/contracts';
import { PROXIMITY_DELAY_OPTIONS, PROXIMITY_RANGE_OPTIONS, PROXIMITY_WHEN_OPTIONS } from '../../../constants/proximity-settings';
import type { ProximityConfig, ProximityWhen } from '../../../types/proximity-state.types';

const pick = <T extends string | number>(value: SettingValue | undefined, options: { value: string }[], fallback: T): T =>
  (typeof value === 'string' || typeof value === 'number') && options.some((option) => option.value === String(value)) ? (value as T) : fallback;

/** Налаштування «Поруч» із SQLite, з default і перевіркою, у числах для рішення. */
export function readProximityConfig(get: (key: string) => SettingValue | undefined): ProximityConfig {
  const device = get('device');
  return {
    enabled: get('enabled') === true,
    device: typeof device === 'string' ? device : null,
    range: pick(get('range'), PROXIMITY_RANGE_OPTIONS, -75),
    delayMs: pick(get('delay'), PROXIMITY_DELAY_OPTIONS, 10) * 1000,
    when: pick<string>(get('when'), PROXIMITY_WHEN_OPTIONS, 'session') as ProximityWhen,
  };
}
