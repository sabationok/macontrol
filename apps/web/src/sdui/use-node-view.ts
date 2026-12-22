'use client';
import type { UiNode } from '@macontrol/contracts';
import { createContext, useContext } from 'react';
import { useStateSelector } from './app-state-store';
import { nodeView } from './node-conditions';
import { readSessionDraft, subscribeSessionDraft } from './session-draft';

export const PageModuleContext = createContext<string | undefined>(undefined);

export function useNodeView(node: UiNode) {
  const module = useContext(PageModuleContext);
  const conditional = 'visibleIf' in node || 'disableIf' in node;
  return useStateSelector((state) => {
    // Контракт звертається до чернетки лише коли доходить до умови scope: 'draft'.
    let draft: ReturnType<typeof readSessionDraft> | undefined;
    return nodeView(node, {
      state,
      get draft() {
        return module ? (draft ??= readSessionDraft(module, state?.mac?.power?.source)) : undefined;
      },
    });
  }, conditional && module ? subscribeSessionDraft : undefined);
}
