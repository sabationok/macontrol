import type { UiDataSpec, UiItems, UiPage } from '@macontrol/contracts';
import { MEMORY_DATA, MEMORY_MODULE, MEMORY_OTHERS_PAGE, MEMORY_PAGE, memoryDataSource } from '../constants/memory';
import { TOP_SORTING } from './memory-page';

const overview = (part: string): UiDataSpec => ({ source: memoryDataSource(MEMORY_DATA.overview), query: { part } });

/**
 * «Ресурси · Інші й система»: куди веде сірий шматок кола «Найбільше їдять». Плитки «Зараз» — решта зайнятої памʼяті,
 * далі системна частина (як на сторінці «Система») і програми, що не влізли в коло, з тим самим порядком, що й «Програми».
 * Детальна, дані з `memory.overview`.
 */
export function buildMemoryOthersPage(): UiPage {
  return {
    id: MEMORY_OTHERS_PAGE,
    module: MEMORY_MODULE,
    title: 'Інші й система',
    icon: { symbol: 'square.stack.3d.up', tone: 'gray' },
    group: 'modules',
    parent: MEMORY_PAGE,
    detail: true,
    children: [
      {
        id: 'others.now',
        type: 'section',
        title: 'Зараз',
        kind: 'summary',
        children: [
          { id: 'others.total', type: 'row', label: 'Займає', unit: 'ГБ', data: overview('others.tile.bytes') },
          { id: 'others.processes', type: 'row', label: 'Процеси', data: overview('others.tile.processes') },
          { id: 'others.cpu', type: 'row', label: 'Процесор', data: overview('others.tile.cpu') },
        ],
      },
      {
        id: 'others.system',
        type: 'section',
        title: 'Система',
        // Рядок «Система» (привʼязана + стиснена) веде на її сторінку; kernel_task — програма системи, якщо є в замірі.
        children: [systemItems('web'), systemItems('mac'), kernelItems('web'), kernelItems('mac')],
      },
      { id: 'others.apps', type: 'section', title: 'Інші програми', children: [othersItems('web'), othersItems('mac')] },
    ],
  };
}

function systemItems(scope: 'web' | 'mac'): UiItems {
  return { id: scope === 'web' ? 'others.system.row' : 'others.system.row.mac', type: 'items', scope, items: [], data: overview(`apps.system.${scope}`) };
}

function kernelItems(scope: 'web' | 'mac'): UiItems {
  return { id: scope === 'web' ? 'others.kernel' : 'others.kernel.mac', type: 'items', scope, items: [], data: overview(`system.kernel.${scope}`) };
}

function othersItems(scope: 'web' | 'mac'): UiItems {
  return {
    id: scope === 'web' ? 'others.list' : 'others.list.mac',
    type: 'items',
    scope,
    items: [],
    empty: 'Усі програми вже в колі',
    ...(scope === 'web' ? { sorting: TOP_SORTING, search: { by: ['title'], placeholder: 'Програма' } } : {}),
    data: overview(`others.${scope}`),
  };
}
