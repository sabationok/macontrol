/**
 * Стан цього клієнта (instance state): тема, «більше не показувати», вигляд — лише в цьому браузері чи Mac-аппці.
 * Одна мапа на клієнт: шлях → де він живе (`instance` або `shared`) і типове значення. Невідомий шлях — `shared`
 * (його дає сервер). Скіл `sdui`, правило «Instance state».
 */
export type InstanceValue = boolean | string | number | null;

export interface InstanceKeyDef {
  where: 'instance' | 'shared';
  default: InstanceValue;
}

export const INSTANCE_KEY_MAP: Readonly<Record<string, InstanceKeyDef>> = {
  /** Одноразові пояснення: `notice.<id>` для кожного сповіщення (`notice.pair.telegram`, …). */
  'notice.*': { where: 'instance', default: null },
  theme: { where: 'instance', default: 'dark' },
};

/** Точний ключ має перевагу; інакше найдовший `<prefix>.*`, що збігається. */
export function instanceDef(path: string): InstanceKeyDef | undefined {
  if (Object.hasOwn(INSTANCE_KEY_MAP, path)) return INSTANCE_KEY_MAP[path];
  let best: string | undefined;
  for (const key of Object.keys(INSTANCE_KEY_MAP)) {
    if (!key.endsWith('.*')) continue;
    const prefix = key.slice(0, -1); // "notice."
    if (path.startsWith(prefix) && (best === undefined || prefix.length > best.length - 1)) best = key;
  }
  return best ? INSTANCE_KEY_MAP[best] : undefined;
}
