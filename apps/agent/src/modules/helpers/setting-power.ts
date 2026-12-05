import { BATTERY_KEY_SUFFIX } from '@macontrol/contracts';
import type { MacState, SettingDefinition } from '@macontrol/contracts';

/** Джерело живлення, для якого беремо значення налаштування: від мережі чи від акумулятора. */
export type PowerSourceKey = 'ac' | 'battery';

/** Визначення налаштування за ключем вузла чи зміни; `battery` — ключ значення від акумулятора (`<key>Battery`). */
export interface ResolvedSettingKey {
  definition: SettingDefinition;
  battery: boolean;
}

/** Поточне джерело зі стану Mac чи воркера: невідоме чи Mac офлайн — від мережі. */
export function powerSourceOf(mac: Pick<MacState, 'power'> | null): PowerSourceKey {
  return mac?.power === 'BAT' ? 'battery' : 'ac';
}

/**
 * Ключ, під яким лежить значення налаштування для джерела: `power: 'both'` на акумуляторі — `<key>Battery`, решта —
 * сам `key` (`battery` — один поріг, лише від акумулятора; без `power` — одне значення на обидва).
 */
export function settingKeyFor(definition: SettingDefinition, power: PowerSourceKey): string {
  return definition.power === 'both' && power === 'battery' ? `${definition.key}${BATTERY_KEY_SUFFIX}` : definition.key;
}

/** Визначення за ключем, зокрема `<key>Battery` для `power: 'both'`; null — такого налаштування немає. */
export function findSettingKey(settings: SettingDefinition[], key: string): ResolvedSettingKey | null {
  const own = settings.find((definition) => definition.key === key);
  if (own) return { definition: own, battery: false };
  if (!key.endsWith(BATTERY_KEY_SUFFIX)) return null;
  const base = key.slice(0, -BATTERY_KEY_SUFFIX.length);
  const definition = settings.find((item) => item.key === base && item.power === 'both');
  return definition ? { definition, battery: true } : null;
}
