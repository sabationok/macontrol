import type { UiPage, UiPageBanner } from '@macontrol/contracts';
import { DOCK_PAGE_ID } from '../constants/dock-page';

export interface ScopedPageBanner extends UiPageBanner {
  scope: 'local' | 'mac';
}

const SCOPE_NOTICES: Record<ScopedPageBanner['scope'], Pick<UiPageBanner, 'text' | 'icon'>> = {
  local: { text: 'Не видно у вебі через інтернет', icon: { symbol: 'desktopcomputer', tone: 'gray' } },
  mac: { text: 'Лише в аппці MaControl', icon: { symbol: 'macwindow', tone: 'gray' } },
};

export function scopeBanners(pages: readonly UiPage[]): ScopedPageBanner[] {
  return pages.flatMap(({ id, scope }): ScopedPageBanner[] => {
    if (id === DOCK_PAGE_ID || (scope !== 'local' && scope !== 'mac')) return [];
    return [{ id: `${id}.scope`, page: id, scope, tone: 'info', ...SCOPE_NOTICES[scope] }];
  });
}
