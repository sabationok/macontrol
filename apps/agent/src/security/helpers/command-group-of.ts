import type { UiEvent } from '@macontrol/contracts';
import { ACTION_GROUPS, SETTING_GROUPS } from '../constants/security';

/** Група команд для кліку чи зміни налаштування; null — команда поза політикою каналів. */
export function commandGroupOf(event: UiEvent): string | null {
  if (event.type === 'action') return ACTION_GROUPS[`${event.action.module}.${event.action.name}`] ?? null;
  const { module, key } = event.change;
  // Варіант живлення (`change.power`) — те саме налаштування, тож ключ і група ті самі.
  return SETTING_GROUPS[`${module}.${key}`] ?? SETTING_GROUPS[`${module}.*`] ?? null;
}
