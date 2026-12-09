import type { StatePatchOp } from '@macontrol/contracts';

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * Різниця двох стейтів як `set`-операції за шляхом (скіл `sdui` «State, bind, show»): обʼєкти порівнюються по
 * ключах углиб, масиви, перехід «обʼєкт ↔ null» і обʼєкт з ключами через крапку (`dicts.options`) — одним `set`.
 * Зниклий ключ — `set` у `null`.
 */
export function diffState(prev: unknown, next: unknown, path = ''): StatePatchOp[] {
  // Ключ із крапкою (ID довідника `proximity.device`) шлях латки не передасть: такий обʼєкт іде одним `set`.
  if (isObject(prev) && isObject(next) && !hasDottedKey(prev) && !hasDottedKey(next)) {
    const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
    return [...keys].flatMap((key) =>
      diffState(prev[key], Object.hasOwn(next, key) ? next[key] : null, path ? `${path}.${key}` : key),
    );
  }
  if (JSON.stringify(prev) === JSON.stringify(next)) return [];
  return [{ path, value: next }];
}

function hasDottedKey(value: Record<string, unknown>): boolean {
  return Object.keys(value).some((key) => key.includes('.'));
}
