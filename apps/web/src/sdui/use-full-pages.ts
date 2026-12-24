'use client';
import type { UiPageLayout, UiShell } from '@macontrol/contracts';
import { useEffect, useState } from 'react';
import type { AppPages } from './app-content';
import type { PageStore } from './page-layout';

export interface FullPages {
  pages: AppPages;
  done: number;
  total: number;
  /** Усі сторінки індексу вже прочитано. */
  complete: boolean;
}

const NONE: AppPages = new Map();
const PARALLEL = 4;

/**
 * Debug «Усе з сервера»: коли `enabled`, читає кожну сторінку індексу через `PageStore.fetch` (той самий шлях, що й
 * перехід, з ETag), по кілька одразу, і рахує прогрес. Вимкнення чи нова спроба зупиняє читання; помилка сторінки не
 * зупиняє решту (така сторінка лишається без вузлів).
 */
export function useFullPages(shell: UiShell | null, store: PageStore | null, enabled: boolean): FullPages {
  const [state, setState] = useState<FullPages>({ pages: NONE, done: 0, total: 0, complete: false });
  const ids = shell?.pages.map((page) => page.id);
  const key = ids?.join('\n') ?? '';
  const fetchPage = store?.fetch;
  useEffect(() => {
    if (!enabled || !ids || !fetchPage) {
      setState({ pages: NONE, done: 0, total: 0, complete: false });
      return;
    }
    let cancelled = false;
    const got = new Map<string, UiPageLayout | null>();
    let done = 0;
    setState({ pages: new Map(), done: 0, total: ids.length, complete: ids.length === 0 });
    const queue = [...ids];
    const worker = async () => {
      for (let id = queue.shift(); id !== undefined && !cancelled; id = queue.shift()) {
        try {
          got.set(id, await fetchPage(id));
        } catch {
          got.set(id, null);
        }
        done += 1;
        if (!cancelled) setState({ pages: new Map(got), done, total: ids.length, complete: done === ids.length });
      }
    };
    void Promise.all(Array.from({ length: Math.min(PARALLEL, ids.length) }, worker));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for the id list
  }, [enabled, key, fetchPage]);
  return state;
}
