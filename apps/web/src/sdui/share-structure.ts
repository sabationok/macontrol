/**
 * Структурний шеринг: `next`, у якому кожна частина, рівна такій самій у `prev`, — це посилання з `prev`. Усе рівне —
 * сам `prev`. Так нове дерево вузлів після патча стейту лишає старі обʼєкти незмінених рядків, і `memo` рендерера
 * пропускає їх: перемальовується лише рядок, чиє значення змінилось.
 */
export function shareStructure<T>(prev: T, next: T): T {
  if (Object.is(prev, next)) return prev;
  if (Array.isArray(prev) && Array.isArray(next)) {
    let same = prev.length === next.length;
    const out = next.map((item, i) => {
      const shared = i < prev.length ? shareStructure(prev[i], item) : item;
      if (shared !== prev[i]) same = false;
      return shared;
    });
    return (same ? prev : out) as T;
  }
  if (isPlainObject(prev) && isPlainObject(next)) {
    const keys = Object.keys(next);
    let same = keys.length === Object.keys(prev).length;
    const out: Record<string, unknown> = {};
    for (const key of keys) {
      const shared = Object.hasOwn(prev, key) ? shareStructure(prev[key], next[key]) : next[key];
      if (shared !== prev[key] || !Object.hasOwn(prev, key)) same = false;
      out[key] = shared;
    }
    return (same ? prev : out) as T;
  }
  return next;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
