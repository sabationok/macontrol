import { PAGE_ID_PATTERN, isPageId } from '@macontrol/contracts';
import type { UiPage } from '@macontrol/contracts';

/** Старт сервера: кожен id сторінки — dot path за шаблоном і єдиний. Дубль чи чужий id зупиняє збирання індексу. */
export function assertPageIds(pages: readonly UiPage[]): void {
  const seen = new Set<string>();
  for (const { id } of pages) {
    if (!isPageId(id)) throw new Error(`Page id "${id}" is outside the pattern ${PAGE_ID_PATTERN.source}`);
    if (seen.has(id)) throw new Error(`Page id "${id}" is declared twice`);
    seen.add(id);
  }
}
