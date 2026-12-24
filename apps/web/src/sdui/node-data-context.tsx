'use client';
import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import type { UiNode } from '@macontrol/contracts';
import type { UiSource } from '@/live/sources';
import type { AppStateStore } from './app-state-store';
import { DataSources, type DataSnapshot } from './data-sources';
import { applyDataValue, mergeDataQuery, queryString, type DataQuery, type DataSpec } from './node-data';

/**
 * Дані вузлів (spec `docs/state-shape-spec.md`, 4б.5). `DataSourcesContext` — клієнт джерел цього Web UI; `null` у
 * хостованому вебі (читач сховища: Vercel, прев'ю), де даних немає, і вузли з `data` показують заглушку.
 */
const DataSourcesContext = createContext<DataSources | null>(null);
const FilterContext = createContext<readonly DataQuery[]>([]);

/** Клієнт джерел для `source.data`: перезапит на `data.stale` стору, повторне читання й `watch` при кожному новому підключенні каналу. */
export function useDataSources(source: UiSource | null, store: AppStateStore): DataSources | null {
  const sources = useMemo(() => (source?.data ? new DataSources(source.data) : null), [source]);
  useEffect(() => {
    if (!sources) return;
    let live = store.getLive();
    const offStale = store.onDataStale((name) => sources.stale(name));
    const offLive = store.subscribeLive(() => {
      const now = store.getLive();
      if (now && !live) sources.resync();
      live = now;
    });
    if (live) sources.resync();
    return () => {
      offStale();
      offLive();
    };
  }, [sources, store]);
  return sources;
}

export function DataSourcesProvider({ value, children }: { value: DataSources | null; children: ReactNode }) {
  return <DataSourcesContext.Provider value={value}>{children}</DataSourcesContext.Provider>;
}

/** Фільтр контексту сторінки або секції (`filter`): вузли всередині додають його до запиту своїх джерел. */
export function DataFilter({ filter, children }: { filter: DataQuery | undefined; children: ReactNode }) {
  const parent = useContext(FilterContext);
  const value = useMemo(() => (filter ? [...parent, filter] : parent), [parent, filter]);
  return <FilterContext.Provider value={value}>{children}</FilterContext.Provider>;
}

export function useDataAvailable(): boolean {
  return useContext(DataSourcesContext) !== null;
}

const LOADING: DataSnapshot = { value: undefined, loading: true, error: null };
const IDLE: DataSnapshot = { value: undefined, loading: false, error: null };

/**
 * Значення джерела вузла: запит із фільтрів предків і `spec.query`, читання з `If-None-Match`, `watch` на час життя
 * вузла, перезапит на `data.stale`. Без клієнта джерел (хостований веб) нічого не просить.
 */
export function useNodeData(spec: DataSpec): DataSnapshot {
  const sources = useContext(DataSourcesContext);
  const filters = useContext(FilterContext);
  const query = mergeDataQuery(filters, spec);
  const key = queryString(query);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the canonical form of `query`
  const stable = useMemo(() => query, [key]);
  const subscribe = useMemo(() => (listener: () => void) => (sources ? sources.subscribe(spec.source, stable, listener) : () => undefined), [sources, spec.source, stable]);
  const read = () => (sources ? (sources.snapshot(spec.source, stable) ?? LOADING) : IDLE);
  return useSyncExternalStore(subscribe, read, read);
}

/** Вузол з `data`: значення джерела поверх його пропів; `null` — вузол не малюється. */
export function useDataNode(node: UiNode & { data: DataSpec }): UiNode | null {
  const { value } = useNodeData(node.data);
  return useMemo(() => {
    const merged = applyDataValue(node as object, value);
    return merged ? ({ ...merged, data: undefined } as UiNode) : null;
  }, [node, value]);
}
