import { isItemArray, type StateItem, type StatePatchOp } from '@macontrol/contracts';

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * Різниця двох стейтів як операції патча (скіл `sdui` «State, bind, show»): обʼєкти порівнюються по ключах углиб,
 * перехід «обʼєкт ↔ null» і обʼєкт з ключами через крапку (`dicts.options`) — одним `set`. Масив записів з `id` —
 * операціями `item.*` над змінними записами (owner, 2026-12-09); інший масив — одним `set`. Зниклий ключ — `set` у
 * `null`.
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
  if (path && isItemArray(prev) && isItemArray(next)) {
    const ops = diffItems(path, prev, next);
    if (ops) return ops;
  }
  return [{ path, value: next }];
}

/**
 * Записи за `id`: зниклі — `item.remove`, нові — `item.add` на своє місце, змінені — `item.set` з полями, що
 * змінились. Спільні записи помінялись місцями — null: тоді масив іде цілком (порядок задає сервер).
 */
function diffItems(path: string, prev: StateItem[], next: StateItem[]): StatePatchOp[] | null {
  const before = new Map(prev.map((item) => [item.id, item]));
  const after = new Set(next.map((item) => item.id));
  const keptBefore = prev.filter((item) => after.has(item.id)).map((item) => item.id);
  const keptAfter = next.filter((item) => before.has(item.id)).map((item) => item.id);
  if (keptBefore.join('\u0000') !== keptAfter.join('\u0000')) return null;
  const ops: StatePatchOp[] = prev.filter((item) => !after.has(item.id)).map((item) => ({ op: 'item.remove', path, id: item.id }));
  next.forEach((item, index) => {
    const old = before.get(item.id);
    if (!old) return void ops.push({ op: 'item.add', path, item, index });
    const set: Record<string, unknown> = {};
    for (const key of new Set([...Object.keys(old), ...Object.keys(item)])) {
      const value = Object.hasOwn(item, key) ? item[key] : null;
      if (JSON.stringify(old[key] ?? null) !== JSON.stringify(value)) set[key] = value;
    }
    if (Object.keys(set).length > 0) ops.push({ op: 'item.set', path, id: item.id, set });
  });
  // Операції важать більше за весь масив (змінилось майже все разом з новими записами) — дешевше цілим.
  return JSON.stringify(ops).length > JSON.stringify(next).length ? null : ops;
}

function hasDottedKey(value: Record<string, unknown>): boolean {
  return Object.keys(value).some((key) => key.includes('.'));
}
