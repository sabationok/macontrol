import type { StatePatch } from '@macontrol/contracts';

/** Гілка стейту самого Debug: її патчі журнал не пише, інакше кожен запис породжував би новий. */
export const DEBUG_STATE_BRANCH = 'debug';

const isDebugPath = (path: string) => path === DEBUG_STATE_BRANCH || path.startsWith(`${DEBUG_STATE_BRANCH}.`);

/** Патч без операцій гілки Debug; null — лишилися тільки вони. */
export function stripDebugOps(patch: StatePatch): StatePatch | null {
  const ops = patch.ops.filter((op) => !isDebugPath(op.path));
  return ops.length ? { ...patch, ops } : null;
}

/** Стейт без гілки Debug (для «Стейту» аудиторій і запису `state.full`). */
export function stripDebugState<T>(state: T): T {
  if (state === null || typeof state !== 'object' || !(DEBUG_STATE_BRANCH in state)) return state;
  const { [DEBUG_STATE_BRANCH]: _debug, ...rest } = state as Record<string, unknown>;
  return rest as T;
}
