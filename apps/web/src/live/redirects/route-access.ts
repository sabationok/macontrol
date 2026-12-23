import { APP_PREFIX, STEP_PATH } from './redirect-flows';

/**
 * Хто може відкрити сторінку (owner, 2026-12-23, рішення 010). Сторінки самі доступ не вирішують:
 * - `private` — лише з живою сесією; без неї сервер каже крок (`next`), і guard веде на його сторінку;
 * - `guest` — вхід і сполучення; із живою сесією guard веде далі (`next` із запиту або головна);
 * - `public` — без перевірки (розбір QR-посилань, сторінки Vercel-збірки).
 * Шлях, якого тут немає, — `private`: нова сторінка закрита, доки її не відкрили тут.
 */
export type RouteAccess = 'private' | 'guest' | 'public';

export const ROUTE_ACCESS: Record<string, RouteAccess> = {
  [STEP_PATH.dashboard]: 'private',
  [STEP_PATH.login]: 'guest',
  [STEP_PATH.pair]: 'guest',
  [`${APP_PREFIX}/redirects`]: 'public',
  [`${APP_PREFIX}/connect`]: 'public',
  [`${APP_PREFIX}/store`]: 'public',
};

export function accessOf(pathname: string): RouteAccess {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return ROUTE_ACCESS[path] ?? 'private';
}
