// Один чистий обчислювач умов UI. Mac-близнюк читає ті самі fixtures/conditions.json.
import type { UiCondition } from './ui';

export function readPath(root: unknown, path: string): { found: boolean; value: unknown } {
  let cur: unknown = root;
  for (const key of path.split('.')) {
    if (cur === null || typeof cur !== 'object' || !Object.hasOwn(cur, key)) return { found: false, value: undefined };
    cur = (cur as Record<string, unknown>)[key];
  }
  return { found: true, value: cur };
}

export interface ConditionSource {
  state: unknown;
  draft?: unknown;
}

function lookup(c: UiCondition, src: ConditionSource): { found: boolean; value: unknown } {
  if (c.scope === 'draft') {
    const d = readPath(src.draft, c.path);
    if (d.found) return d;
  }
  return readPath(src.state, c.path);
}

export function evalCondition(c: UiCondition, src: ConditionSource): boolean {
  const r = lookup(c, src);
  const list = Array.isArray(c.value) ? c.value : c.value === undefined ? [] : [c.value];
  switch (c.op) {
    case 'eq':
      return r.found && r.value === c.value;
    case 'neq':
      return !r.found || r.value !== c.value;
    case 'in':
      return r.found && list.some((v) => v === r.value);
    case 'nin':
      return !r.found || !list.some((v) => v === r.value);
    case 'truthy':
      return r.found && !!r.value;
    case 'falsy':
      return !r.found || !r.value;
    default:
      return false;
  }
}

/** Будь-яка умова істинна → вимкнено. */
export function isDisabled(conds: UiCondition[] | undefined, src: ConditionSource): boolean {
  return !!conds && conds.some((c) => evalCondition(c, src));
}

/** Усі умови істинні → видно. */
export function isVisible(conds: UiCondition[] | undefined, src: ConditionSource): boolean {
  return !conds || conds.every((c) => evalCondition(c, src));
}

export function conditionPaths(conds?: UiCondition[]): { scope: 'state' | 'draft'; path: string }[] {
  return (conds ?? []).map((c) => ({ scope: c.scope ?? 'state', path: c.path }));
}
