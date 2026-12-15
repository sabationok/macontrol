'use client';
import type { AppState } from '@macontrol/contracts';
import { instanceStateTree, type InstanceTree } from '@/instance-state/instance-state';

/** Стейт для `bind` / `show`: сервер + instance-шляхи з мапи (`notice.pair.telegram`, `theme`). Шлях без `instance` у мапі читається з сервера. */
export type BindState = AppState;

let memo: { state: AppState; tree: InstanceTree; merged: BindState } | null = null;

/**
 * Той самий обʼєкт, поки не змінились ні стейт сервера, ні instance-значення: `useSyncExternalStore` і `memo`
 * рендерера тоді не перемальовують даремно. Instance-шляхи не можуть збігатись з верхнім рівнем AppState.
 */
export function withInstanceState(state: AppState | undefined): BindState | undefined {
  if (state === undefined) return undefined;
  const tree = instanceStateTree();
  if (memo?.state === state && memo.tree === tree) return memo.merged;
  const merged = { ...state, ...tree } as BindState;
  memo = { state, tree, merged };
  return merged;
}
