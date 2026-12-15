'use client';
import type { UiShell } from '@macontrol/contracts';
import { createContext, useContext } from 'react';
import type { PageStore } from './page-layout';

/** Що клієнт сам отримав від сервера: індекс роутів і сторінки. Їх читає вузол `json` (`source: index | pages`). */
export interface DebugSources {
  shell: UiShell | null;
  pages: PageStore | null;
}

const DebugSourcesContext = createContext<DebugSources>({ shell: null, pages: null });

export const DebugSourcesProvider = DebugSourcesContext.Provider;

export function useDebugSources(): DebugSources {
  return useContext(DebugSourcesContext);
}
