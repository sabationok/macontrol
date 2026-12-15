import type { UiScope } from '@macontrol/contracts';
import { isVisibleInScope } from '../../modules/helpers/is-visible-in-scope';
import type { ScopedPageBanner } from '../../modules/helpers/scope-banners';
import { PAGE_BANNERS_PATH, STATE_BRANCH_SCOPES } from '../constants/state-branch-scopes';

/** Scope налаштування з його визначення (`branch` — гілка модуля в стейті); `null` — такого визначення немає. */
export type SettingScopeOf = (branch: string, key: string) => UiScope | null;

/**
 * Ключ налаштування за шляхом стейту: `<m>.settings.<key>`, `<m>.draft.settings.<key>`, `<m>.session.settings.<key>`
 * і поля чернетки `<m>.draft.<rest>` (ключ `draft.<rest>`). Інший шлях — не налаштування.
 */
function settingKeyAt(segments: string[]): string | null {
  const [, a, b, ...more] = segments;
  const rest = (head: string[]) => (head.length ? head.join('.') : null);
  if (a === 'settings') return rest([b, ...more].filter(Boolean));
  if ((a === 'draft' || a === 'session') && b === 'settings') return rest(more);
  if (a === 'draft' && b) return `draft.${[b, ...more].join('.')}`;
  return null;
}

/**
 * Scope гілки: найдовший префікс з мапи; налаштування — scope свого визначення (`settingScope`). Невідоме
 * налаштування — 'mac' (fail closed): його не побачить ні Vercel, ні локальний web.
 */
export function stateBranchScope(path: string, settingScope: SettingScopeOf): UiScope {
  const segments = path.split('.');
  const key = settingKeyAt(segments);
  if (key) return settingScope(segments[0], key) ?? 'mac';
  let best: UiScope = 'all';
  let length = -1;
  for (const [prefix, scope] of Object.entries(STATE_BRANCH_SCOPES)) {
    if ((path === prefix || path.startsWith(`${prefix}.`)) && prefix.length > length) {
      best = scope;
      length = prefix.length;
    }
  }
  return best;
}

/**
 * Значення за `path` лише з гілками, які бачить `audience`. `undefined` — гілки цьому scope не видно зовсім.
 * Одна функція для повного стейту й для кожної операції патча.
 */
export function filterStateAt(
  path: string,
  value: unknown,
  audience: UiScope,
  settingScope: SettingScopeOf,
): unknown {
  if (path && !isVisibleInScope({ scope: stateBranchScope(path, settingScope) }, audience)) return undefined;
  if (path === PAGE_BANNERS_PATH && Array.isArray(value)) {
    if (audience === 'mac') return [];
    return (value as ScopedPageBanner[])
      .filter((banner) => isVisibleInScope(banner, audience))
      .map(({ scope: _scope, ...banner }) => banner);
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    const filtered = filterStateAt(path ? `${path}.${key}` : key, child, audience, settingScope);
    if (filtered !== undefined) out[key] = filtered;
  }
  return out;
}
