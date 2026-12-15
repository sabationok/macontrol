import type { MacState, PowerVariant } from '@macontrol/contracts';

/** Джерело живлення, для якого беремо значення налаштування: від мережі чи від акумулятора. */
export type PowerSourceKey = PowerVariant;

/** Поточне джерело зі стану Mac чи воркера: невідоме чи Mac офлайн — від мережі. */
export function powerSourceOf(mac: Pick<MacState, 'power'> | null): PowerSourceKey {
  return mac?.power === 'BAT' ? 'battery' : 'ac';
}
