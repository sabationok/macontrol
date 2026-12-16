'use client';
import type { UiEvent, UiPageLayout, UiShell } from '@macontrol/contracts';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { AppStateStore } from '@/sdui/app-state-store';
import { toReadOnlyLayout, type PageStore } from '@/sdui/page-layout';
import type { UiSource } from './sources';

/** Скільки відкритих сторінок тримаємо: перехід назад на них не чекає мережі, `rev` звіряється у фоні. */
const CACHED_PAGES = 8;

/** Сторінки лише для перегляду кешуються в одному екземплярі: `layoutNodes` дивиться на сам об'єкт. */
const viewOnlyPages = new WeakMap<UiPageLayout, UiPageLayout>();
function viewOnlyOf(layout: UiPageLayout): UiPageLayout {
  let view = viewOnlyPages.get(layout);
  if (!view) {
    view = toReadOnlyLayout(layout);
    viewOnlyPages.set(layout, view);
  }
  return view;
}

const NO_LIVE = () => false;
const NO_SUBSCRIBE = () => () => undefined;

/**
 * Індекс роутів і сторінка на екрані. Без опитування (spec `state-shape-spec.md` 4б.0): індекс читається раз при
 * відкритті, сторінка раз при переході. Далі сервер сам каже живим каналом `live`, що сторінка змінилась
 * (`layout.updated`): `auto` — тягнемо одразу, інакше сторінка в `stale` і чекає `reload` («Оновити»). Після обриву
 * каналу, коли він знову підключився, індекс і сторінка звіряються один раз. Без каналу (Vercel) читається лише
 * відкриття і `reload`. Кожен запит з ETag: незмінне повертає `304` і не перемальовується. Інші сторінки не тягнемо.
 * Запити `refresh` йдуть по черзі, один за одним. Помилку сервера `send` кидає далі.
 */
export function useUiLayout(source: UiSource, live?: AppStateStore) {
  const [shell, setShell] = useState<UiShell | null>(null);
  const [pages, setPages] = useState<ReadonlyMap<string, UiPageLayout | null>>(new Map());
  const tags = useRef(new Map<string, string | null>());
  const current = useRef<string | null>(null);

  const loadPage = useCallback(
    async (pageId: string) => {
      const result = await source.page(pageId, tags.current.get(pageId) ?? null);
      if (result === null) return;
      tags.current.delete(pageId);
      tags.current.set(pageId, result?.tag ?? null);
      setPages((prev) => {
        const next = new Map(prev);
        next.delete(pageId);
        next.set(pageId, result?.data ?? null);
        for (const id of next.keys()) {
          if (next.size <= CACHED_PAGES) break;
          next.delete(id);
          tags.current.delete(id);
        }
        return next;
      });
    },
    [source],
  );

  const load = useCallback(async () => {
    const result = await source.shell(tags.current.get('') ?? null);
    if (result) {
      tags.current.set('', result.tag);
      // Джерело тимчасово без індексу (Vercel): лишаємо останній отриманий.
      setShell((prev) => result.data ?? prev);
    }
    if (current.current) await loadPage(current.current);
  }, [source, loadPage]);

  const connected = useSyncExternalStore(live?.subscribeLive ?? NO_SUBSCRIBE, live?.getLive ?? NO_LIVE, NO_LIVE);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [stale, setStale] = useState<ReadonlySet<string>>(new Set());

  // Читання індексу і сторінки на екрані йдуть по черзі: подія посеред читання не губиться і не дублює його.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const needsSync = useRef(false);
  const refresh = useCallback((): Promise<void> => {
    queue.current = queue.current.then(async () => {
      try {
        await load();
        needsSync.current = false;
        setError(null);
        setStatus(null);
      } catch (e) {
        needsSync.current = true;
        setError(e instanceof Error ? e.message : String(e));
        setStatus((e as { status?: number }).status ?? null);
      } finally {
        setLoaded(true);
      }
    });
    return queue.current;
  }, [load]);

  // Відкриття: одне читання індексу на джерело. Повторний запуск ефекту (StrictMode) того самого джерела пропускається.
  const opened = useRef<UiSource | null>(null);
  useEffect(() => {
    if (opened.current === source) return;
    opened.current = source;
    void refresh();
  }, [source, refresh]);

  // Канал підключився після обриву або після невдалого читання: могли бути пропущені `layout.updated`, звіряємо індекс
  // і сторінку один раз. Перше підключення після успішного відкриття нічого не читає.
  const wasConnected = useRef(false);
  const [disconnected, setDisconnected] = useState(false);
  useEffect(() => {
    if (connected) {
      wasConnected.current = true;
      setDisconnected(false);
      if (needsSync.current) void refresh();
    } else if (wasConnected.current) {
      needsSync.current = true;
      setDisconnected(true);
    }
  }, [connected, refresh]);

  useEffect(
    () =>
      live?.onLayoutUpdated(({ pageId, auto }) => {
        const shown = pageId === '' || pageId === current.current;
        if (!shown) {
          // Закешована, але не на екрані: при переході вона звіриться за ETag сама.
          return;
        }
        if (auto) void (pageId === '' ? refresh() : loadPage(pageId).catch(() => undefined));
        else setStale((prev) => new Set(prev).add(pageId));
      }),
    [live, refresh, loadPage],
  );

  /** «Оновити» на плашці: підтягнути все, що сервер оголосив новим. */
  const reload = useCallback(async () => {
    setStale(new Set());
    await refresh();
  }, [refresh]);

  const open = useCallback(
    (pageId: string) => {
      if (current.current === pageId) return;
      current.current = pageId;
      loadPage(pageId).catch(() => undefined);
    },
    [loadPage],
  );
  // `session.control: false` — пристрій лише для перегляду: кожна сторінка віддається в режимі читання.
  const viewOnly = shell?.session?.control === false;
  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  const fetchPage = useCallback(
    async (pageId: string) => {
      const held = pagesRef.current.get(pageId);
      // ETag лише для сторінки, яку клієнт справді тримає: 304 тоді віддає її саму.
      const result = await source.page(pageId, held ? (tags.current.get(pageId) ?? null) : null);
      return result === null ? (held ?? null) : (result?.data ?? null);
    },
    [source],
  );
  const store = useMemo<PageStore>(
    () => ({
      get: (pageId) => {
        const layout = pages.get(pageId);
        return layout && viewOnly ? viewOnlyOf(layout) : layout;
      },
      open,
      loaded: () => pages,
      fetch: async (pageId) => {
        const layout = await fetchPage(pageId);
        return layout && viewOnly ? viewOnlyOf(layout) : layout;
      },
    }),
    [pages, open, viewOnly, fetchPage],
  );

  const send = useCallback(
    async (event: UiEvent) => {
      await source.send?.(event);
    },
    [source],
  );

  return { shell, pages: store, error, disconnected, unauthorized: status === 401, loaded, send, stale: stale.size > 0, reload, viewOnly };
}
