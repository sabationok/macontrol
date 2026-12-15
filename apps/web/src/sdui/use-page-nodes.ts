'use client';
import type { UiNode, UiPageLayout } from '@macontrol/contracts';
import { useCallback, useRef, useSyncExternalStore } from 'react';
import { subscribeInstanceState } from '@/instance-state/instance-state';
import { useAppStateStore } from './app-state-store';
import { withInstanceState, type BindState } from './instance-bind';
import { layoutNodes } from './page-layout';
import { shareStructure } from './share-structure';

const EMPTY: UiNode[] = [];

/**
 * Вузли сторінки на екрані за поточного стейту. Патч стейту перебудовує дерево, але незмінені рядки лишаються тими
 * самими обʼєктами (`shareStructure`): якщо патч сторінки не стосується, компонент не перемальовується зовсім, а
 * якщо стосується — `memo` рендерера перемальовує лише змінені рядки.
 */
export function usePageNodes(layout: UiPageLayout | null | undefined): UiNode[] {
  const store = useAppStateStore();
  const cache = useRef<{ layout?: UiPageLayout | null; state?: BindState; ready: boolean; nodes: UiNode[] }>({ ready: false, nodes: EMPTY });
  const subscribe = useCallback(
    (listener: () => void) => {
      const offStore = store?.subscribe(listener) ?? (() => undefined);
      const offInstance = subscribeInstanceState(listener);
      return () => {
        offStore();
        offInstance();
      };
    },
    [store],
  );
  const read = useCallback(() => {
    const state = withInstanceState(store?.getSnapshot());
    const c = cache.current;
    if (c.ready && c.layout === layout && c.state === state) return c.nodes;
    c.nodes = layout ? shareStructure(c.nodes, layoutNodes(layout, state)) : EMPTY;
    c.layout = layout;
    c.state = state;
    c.ready = true;
    return c.nodes;
  }, [store, layout]);
  return useSyncExternalStore(subscribe, read, read);
}
