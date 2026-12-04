import { BATTERY_KEY_SUFFIX, type UiEvent } from '@macontrol/contracts';
import { ACTION_GROUPS, SETTING_GROUPS } from '../constants/security';

/** Група команд для кліку чи зміни налаштування; null — команда поза політикою каналів. */
export function commandGroupOf(event: UiEvent): string | null {
  if (event.type === 'action') return ACTION_GROUPS[`${event.action.module}.${event.action.name}`] ?? null;
  const { module, key } = event.change;
  // Значення від акумулятора (`<key>Battery`) — те саме налаштування, тож і група та сама.
  const base = key.endsWith(BATTERY_KEY_SUFFIX) ? key.slice(0, -BATTERY_KEY_SUFFIX.length) : key;
  return SETTING_GROUPS[`${module}.${key}`] ?? SETTING_GROUPS[`${module}.${base}`] ?? SETTING_GROUPS[`${module}.*`] ?? null;
}
