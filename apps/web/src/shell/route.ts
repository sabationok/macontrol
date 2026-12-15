'use client';
import { useEffect, useMemo, useState } from 'react';

/**
 * Адреса сторінки: `/app/` + id сторінки, де `.` → `/` (`/app/web-ui/devices`), далі параметри сторінки-шаблону, кожен
 * закодований окремо (`/app/memory/app/<key>`). Роут у клієнті — рядок `pageRoute` з контракту (`memory.app/<key>`):
 * id, потім параметри через `/`. Усе, що перетворює id ↔ адресу, живе тут (docs/web-routes-spec.md).
 */
const BASE = '/app';
const CHANGE = 'macontrol:route';

/** Роут (`memory.app/<key>`) → адреса (`/app/memory/app/<key>`). Порожній роут — корінь `/app`. */
export function routeHref(route: string): string {
  if (!route) return `${BASE}/`;
  const [id = '', ...params] = route.split('/');
  return [BASE, ...id.split('.'), ...params].join('/');
}

/**
 * Адреса → роут. Id шукаємо за індексом: найдовший префікс сегментів, що є id сторінки; решта — параметри.
 * Невідомий id лишається цілим рядком (індекс ще не прийшов або сторінки немає).
 */
export function routeOfPath(pathname: string, ids: ReadonlySet<string>): string {
  const rest = pathname.startsWith(BASE) ? pathname.slice(BASE.length) : pathname;
  const segments = rest.split('/').filter(Boolean);
  for (let k = segments.length; k > 0; k--) {
    const id = segments.slice(0, k).join('.');
    if (ids.has(id)) return [id, ...segments.slice(k)].join('/');
  }
  return segments.join('.');
}

/** Старе посилання: сторінка в `#id` чи `?page=id` на корені застосунку (`/app`, на Vercel `/`) переїжджає в адресу; решта hash (вкладка, Telegram, `p=`) не чіпається. */
function migrateLegacy(): void {
  const { pathname, search, hash } = window.location;
  const root = pathname.replace(/\/$/, '');
  if (root !== BASE && root !== '') return;
  const params = new URLSearchParams(search);
  const legacyQuery = params.get('page');
  const legacyHash = hash.slice(1);
  const fromHash = legacyHash && !legacyHash.includes('=') ? legacyHash : '';
  const route = legacyQuery || fromHash;
  if (!route) return;
  params.delete('page');
  const rest = params.toString();
  history.replaceState(null, '', `${routeHref(decodeURIComponent(route))}${rest ? `?${rest}` : ''}${legacyQuery ? hash : ''}`);
}

/** Перехід на сторінку: адреса в історії і сповіщення підписників (`popstate` приходить лише від кнопок браузера). */
export function navigate(route: string): void {
  const href = routeHref(route);
  if (href === window.location.pathname) return;
  history.pushState(null, '', href);
  window.dispatchEvent(new Event(CHANGE));
}

/** Поточний роут за адресою; `ids` — id сторінок з індексу. Повертає також `go`, що пише адресу в історію. */
export function useRoute(ids: ReadonlySet<string>): [string, (route: string) => void] {
  const [pathname, setPathname] = useState('');
  useEffect(() => {
    migrateLegacy();
    const read = () => setPathname(window.location.pathname);
    read();
    window.addEventListener('popstate', read);
    window.addEventListener(CHANGE, read);
    return () => {
      window.removeEventListener('popstate', read);
      window.removeEventListener(CHANGE, read);
    };
  }, []);
  const route = useMemo(() => routeOfPath(pathname, ids), [pathname, ids]);
  return [route, navigate];
}
