import type { ModuleSessionView } from '../types/module-sessions-port';
import type { ModuleManifest } from '../types/module-manifest';
import type { SessionStateOf } from '@macontrol/contracts';

/** Дерево стейту: крапка в назві — вкладеність (spec «Правила», п. 3). */
export type StateTree = Record<string, unknown>;

/** Обʼєкти-значення листка (`{ ac, battery }`), які не можна плутати з дітьми. */
const LEAF_OBJECTS = new WeakSet<object>();

/** Помічає обʼєкт значенням листка. */
export function leafObject<T extends object>(value: T): T {
  LEAF_OBJECTS.add(value);
  return value;
}

const isChildren = (value: unknown): value is StateTree =>
  value !== null && typeof value === 'object' && !Array.isArray(value) && !LEAF_OBJECTS.has(value);

/**
 * Кладе `value` за шляхом через крапку. Лист, що має й значення, й дітей, стає `{ on, ...діти }`
 * (`events.ending.awake` + `.lead` → `{ on, lead }`).
 */
export function setTreePath(tree: StateTree, path: string, value: unknown): void {
  const keys = path.split('.');
  const last = keys.pop() as string;
  let node = tree;
  for (const key of keys) {
    const next = node[key];
    if (isChildren(next)) {
      node = next;
      continue;
    }
    const created: StateTree = next === undefined ? {} : { on: next };
    node[key] = created;
    node = created;
  }
  const existing = node[last];
  if (isChildren(existing)) {
    existing.on = value;
    return;
  }
  node[last] = value;
}

/** Гілка модуля в AppState: `stateKey`, інакше `id`. */
export function stateKeyOf(module: Pick<ModuleManifest, 'id' | 'stateKey'>): string {
  return module.stateKey ?? module.id;
}

/** Сесія, яку веде сервер, у формі стейту: `endKey` — поле кінця (`until` / `sleepAt`). */
export function serverSessionState<K extends string>(session: ModuleSessionView, endKey: K): SessionStateOf<Record<K, string | null>> {
  return {
    startedAt: session.startedAt,
    [endKey]: session.endsAt,
    phase: session.phase,
    pausedAt: session.pausedAt,
    remainingSeconds: session.remainingSeconds,
  } as SessionStateOf<Record<K, string | null>>;
}

/** Сесія, яку веде стара аппка (лише в стані Mac): паузи немає. */
export function appSessionState<K extends string>(startedAt: string, end: string | null, endKey: K): SessionStateOf<Record<K, string | null>> {
  return { startedAt, [endKey]: end, phase: 'running', pausedAt: null, remainingSeconds: null } as SessionStateOf<Record<K, string | null>>;
}
