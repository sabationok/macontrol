import type { UiNodeRow, UiPageLayout } from './ui';

/**
 * Роут сторінки: `id` сторінки і значення параметрів шаблону (`UiPage.params`) через `/` — `traffic-network/7`.
 * Сторінка без параметрів — просто її id. Значення кодуються, тож `/` у значенні не ламає роут.
 */
export interface UiRoute {
  pageId: string;
  params: Record<string, string>;
}

/** Адреса сторінки-шаблону з параметрами в порядку `names`: `pageRoute('traffic-network', ['id'], { id: 7 })`. */
export function pageRoute(pageId: string, names: readonly string[] = [], params: Record<string, string | number> = {}): string {
  return [pageId, ...names.map((name) => encodeURIComponent(String(params[name] ?? '')))].join('/');
}

/** Роут з адреси; `names` — `UiPage.params` сторінки з індексу (без них зайві сегменти відкидаються). */
export function parseRoute(route: string, namesOf: (pageId: string) => readonly string[] | undefined): UiRoute {
  const [pageId = '', ...rest] = route.split('/');
  const names = namesOf(pageId) ?? [];
  const params: Record<string, string> = {};
  names.forEach((name, index) => {
    if (rest[index] !== undefined) params[name] = decodeURIComponent(rest[index]);
  });
  return { pageId, params };
}

const FORBIDDEN = new Set(['__proto__', 'prototype', 'constructor']);

/** `{ключ}` у рядку → значення параметра; невідомий ключ лишається як є. */
export function fillParams(text: string, params: Readonly<Record<string, string>>): string {
  return text.replace(/\{(\w+)\}/g, (all, key: string) => (!FORBIDDEN.has(key) && Object.hasOwn(params, key) ? params[key] : all));
}

function fillDeep(value: unknown, params: Readonly<Record<string, string>>): unknown {
  if (typeof value === 'string') return value.includes('{') ? fillParams(value, params) : value;
  if (Array.isArray(value)) return value.map((item) => fillDeep(item, params));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) if (!FORBIDDEN.has(key)) out[key] = fillDeep(item, params);
    return out;
  }
  return value;
}

/**
 * Сторінка-шаблон для конкретного запису: `{ключ}` у пропах усіх рядків (шляхи `bind` / `show` / `dict`, параметри
 * дій, `open`) → значення роуту. Без параметрів — та сама сторінка. Чиста функція: кеш тримає клієнт.
 */
export function instantiatePage(layout: UiPageLayout, params: Readonly<Record<string, string>>): UiPageLayout {
  if (Object.keys(params).length === 0) return layout;
  const nodes: Record<string, UiNodeRow> = {};
  for (const [id, row] of Object.entries(layout.nodes)) nodes[id] = { ...row, node: fillDeep(row.node, params) as UiNodeRow['node'] };
  return { ...layout, nodes };
}

/** Пропи сторінки чи модуля з індексу з параметрами роуту в шляхах `bind`. */
export function instantiateInfo<T extends object>(info: T, params: Readonly<Record<string, string>>): T {
  return Object.keys(params).length === 0 ? info : (fillDeep(info, params) as T);
}
