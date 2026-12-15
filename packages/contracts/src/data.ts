// Дані за запитом: вузол UI несе лише конфіг джерела, значення клієнт просить сам, коли сторінка відкрита
// (spec `docs/state-shape-spec.md`, «Дані за запитом, не в стейті» і крок 4б).

/** Параметри запиту даних: фільтри предків і власні параметри вузла. */
export type UiDataQuery = Record<string, string | number | boolean>;

/**
 * Конфіг даних вузла. `source` — `<module>.<name>`. Запит клієнта: `{ ...фільтри предків, ...query }` (від верхнього
 * предка до найближчого, свій параметр перекриває успадкований); `inherit: false` — лише власний `query`.
 */
export interface UiDataSpec {
  source: string;
  query?: UiDataQuery;
  inherit?: boolean;
}

/** Відповідь джерела. `rev` — хеш значення: той самий зміст дає той самий ETag. */
export interface UiDataReply {
  source: string;
  rev: string;
  value: unknown;
  /** Лише на сокеті (немає ETag-запиту, відповідь треба зіставити із запитом): запит, на який це відповідь. */
  query?: UiDataQuery;
}

/** `data.get` на сокеті (аналог `GET /api/ui/data/:source`): `ifRev` збігся — `data.notModified`. */
export interface UiDataGet {
  source: string;
  query?: UiDataQuery;
  ifRev?: string;
}

/** `data.notModified`: `ifRev` збігся, значення те саме. */
export interface UiDataNotModified {
  source: string;
  rev: string;
  query?: UiDataQuery;
}

/** `data.stale`: джерело змінилось; лише підписникам (`data.watch`) цього джерела, клієнт перезапитує. Значення в події немає. */
export interface UiDataStale {
  source: string;
}

/** `data.watch`: клієнт підписується на джерела своїх видимих вузлів; відповідь — лише `data.stale` цих джерел. */
export interface UiDataWatch {
  sources: string[];
}

/** `data.unwatch`: вузол сховався або зник — клієнт відписується від його джерел. */
export interface UiDataUnwatch {
  sources: string[];
}
