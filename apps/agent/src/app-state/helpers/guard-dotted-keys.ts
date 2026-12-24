/**
 * Writer guard (docs/state-shape-spec.md «Крок 7», крок 0): крапка в шляху — завжди вкладеність, тож ключ обʼєкта стейту
 * не містить крапки. Поза production така гілка кидає помилку з повним шляхом; у production ключ відкидається, а шлях
 * один раз логується (`onDropped`).
 */
export type DottedKeyMode = 'throw' | 'drop';

/** Режим за стадією: production відкидає ключ, решта (dev, preview, тести) кидає. */
export function dottedKeyModeOf(stage: string | undefined): DottedKeyMode {
  return stage === 'production' ? 'drop' : 'throw';
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** Повертає стейт без ключів з крапкою (або кидає). `onDropped` кличеться раз на шлях; `seen` ділиться між викликами. */
export function guardDottedKeys<T>(value: T, mode: DottedKeyMode, onDropped: (path: string) => void, seen = new Set<string>(), path = ''): T {
  if (Array.isArray(value)) return value.map((item, index) => guardDottedKeys(item, mode, onDropped, seen, `${path}[${index}]`)) as T;
  if (!isPlainObject(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    const childPath = path ? `${path}.${key}` : key;
    if (key.includes('.')) {
      if (mode === 'throw') throw new Error(`State key contains a dot: "${key}" at ${path || '<root>'} (full path ${childPath}). A dot is nesting: nest the data by segments or use a list of { id, … }.`);
      if (!seen.has(childPath)) {
        seen.add(childPath);
        onDropped(childPath);
      }
      continue;
    }
    out[key] = guardDottedKeys(child, mode, onDropped, seen, childPath);
  }
  return out as T;
}
