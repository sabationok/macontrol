import type { UiItems, UiPage } from '@macontrol/contracts';
import { MEMORY_APPS_PAGE, MEMORY_MODULE, memoryDataSource } from '../constants/memory';
import type { ModulePagesContext } from '../../modules/types/module-manifest';
import { MEMORY_SETTING } from '../constants/memory-settings';
import { TOP_SORTING } from './memory-page';

/**
 * «Ресурси · Програми»: усі програми з памʼяттю й процесором, пошук, фільтр «Від» і порядок на вибір (за замовчуванням за
 * розміром, є й за процесором). Кожна програма відкриває свою сторінку; останній рядок «Система» (привʼязана + стиснена)
 * відкриває сторінку системи. Дані — частини `apps.*` джерела `memory.overview`.
 */
export function buildMemoryAppsPage(ctx: ModulePagesContext): UiPage {
  return {
    id: MEMORY_APPS_PAGE,
    module: MEMORY_MODULE,
    title: 'Програми',
    icon: { symbol: 'square.grid.2x2', tone: 'yellow' },
    group: 'modules',
    children: [
      // «Показати» (кількість) тут не потрібне: сторінка саме для всіх програм; лишається «Від».
      { id: 'apps.filter', type: 'section', children: [ctx.settingNode(MEMORY_SETTING.topMin)] },
      {
        id: 'apps.list.section',
        type: 'section',
        footer: 'Програма рахується разом зі своїми процесами. Процесор — відсоток одного ядра, як у Моніторі активності.',
        children: [appsItems('web'), appsItems('mac'), systemItems('web'), systemItems('mac')],
      },
    ],
  };
}

const overview = (part: string) => ({ source: memoryDataSource('overview'), query: { part } });

function appsItems(scope: 'web' | 'mac'): UiItems {
  return {
    id: scope === 'web' ? 'apps.list' : 'apps.list.mac',
    type: 'items',
    scope,
    items: [],
    empty: 'Немає даних',
    missing: { text: 'Ще немає заміру памʼяті: воркер пришле його за кілька секунд' },
    ...(scope === 'web' ? { sorting: TOP_SORTING, search: { by: ['title'], placeholder: 'Програма' } } : {}),
    data: overview(`apps.${scope}`),
  };
}

/** «Система» під списком: без сортування й пошуку, щоб не змішатись із програмами. */
function systemItems(scope: 'web' | 'mac'): UiItems {
  return { id: scope === 'web' ? 'apps.system' : 'apps.system.mac', type: 'items', scope, items: [], data: overview(`apps.system.${scope}`) };
}
