/**
 * Чисті частини вузлів з даними (spec `docs/state-shape-spec.md`, 4б.5): запит із фільтрів предків, ключ запиту,
 * злиття значення джерела з пропами вузла. Без React і без рантайм-імпортів контрактів: тести йдуть під `node --test`.
 */

/** Параметри запиту: лише скаляри (як `UiDataQuery` у контрактах). */
export type DataQuery = Record<string, string | number | boolean>;

/** Конфіг даних вузла (як `UiDataSpec`). */
export interface DataSpec {
  source: string;
  query?: DataQuery;
  inherit?: boolean;
}

/**
 * Запит вузла: `{ ...фільтри предків (від верхнього до найближчого), ...data.query }`; `inherit: false` — лише власний
 * `query`. Фільтри без значення (`undefined`) пропускаються, свій параметр перекриває успадкований.
 */
export function mergeDataQuery(filters: readonly (DataQuery | undefined)[], spec: DataSpec): DataQuery {
  const inherited = spec.inherit === false ? [] : filters;
  return Object.assign({}, ...inherited.filter(Boolean), spec.query ?? {}) as DataQuery;
}

/** Канонічний рядок запиту: пари `name=value`, відсортовані за іменем; `Mac` і веб дають той самий ключ. */
export function queryString(query: DataQuery): string {
  return Object.keys(query)
    .filter((name) => {
      const value = query[name];
      return typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value));
    })
    .sort()
    .map((name) => `${encodeURIComponent(name)}=${encodeURIComponent(String(query[name]))}`)
    .join('&');
}

/** Ключ запиту джерела: той самий запит — той самий ключ, байтом. */
export function dataKey(source: string, query: DataQuery): string {
  const qs = queryString(query);
  return qs ? `${source}?${qs}` : source;
}

/** Адреса `GET` значення джерела. */
export function dataPath(source: string, query: DataQuery): string {
  const qs = queryString(query);
  return `/api/ui/data/${encodeURIComponent(source)}${qs ? `?${qs}` : ''}`;
}

/**
 * Пропи вузла за значенням джерела: `null` — вузол не малюється; обʼєкт — його поля поверх статичних пропів;
 * `undefined` (значення ще немає) — вузол як прийшов.
 */
export function applyDataValue<T extends object>(props: T, value: unknown): T | null {
  if (value === undefined) return props;
  if (value === null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) return props;
  return { ...props, ...(value as object) };
}
