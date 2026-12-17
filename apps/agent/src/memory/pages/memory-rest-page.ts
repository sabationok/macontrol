import type { UiItems, UiPage } from '@macontrol/contracts';
import { MEMORY_DATA, MEMORY_MODULE, MEMORY_PAGE, MEMORY_REST_PAGE, memoryDataSource } from '../constants/memory';
import { TOP_SORTING } from './memory-page';

/**
 * «Памʼять · Решта»: програми, що сховав фільтр огляду (`top.count` / `top.min`): ті самі картки, сортування й пошук, що в списку.
 * Детальна: не в меню; дані — частини `rest.web` / `rest.mac` джерела `memory.overview`.
 */
export function buildMemoryRestPage(): UiPage {
  return {
    id: MEMORY_REST_PAGE,
    module: MEMORY_MODULE,
    title: 'Решта',
    icon: { symbol: 'memorychip', tone: 'yellow' },
    group: 'modules',
    parent: MEMORY_PAGE,
    detail: true,
    children: [{ id: 'rest.section', type: 'section', footer: 'Програми, яких не видно в огляді через фільтр.', children: [restItems('web'), restItems('mac')] }],
  };
}

function restItems(scope: 'web' | 'mac'): UiItems {
  return {
    id: scope === 'web' ? 'rest.list' : 'rest.list.mac',
    type: 'items',
    scope,
    items: [],
    empty: 'Немає даних',
    ...(scope === 'web' ? { sorting: TOP_SORTING, search: { by: ['title'], placeholder: 'Програма' } } : {}),
    data: { source: memoryDataSource(MEMORY_DATA.overview), query: { part: `rest.${scope}` } },
  };
}
