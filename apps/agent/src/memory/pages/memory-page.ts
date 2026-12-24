import { showUnless, showWhen } from '@macontrol/contracts';
import type { UiItems, UiNode, UiPage, UiSorting } from '@macontrol/contracts';
import { MEMORY_MODULE, MEMORY_PAGE, MEMORY_RESOURCE_KINDS } from '../constants/memory';
import type { ModulePagesContext } from '../../modules/types/module-manifest';
import { MEMORY_SETTING } from '../constants/memory-settings';
import { memoryResourceExpand, memoryResourceRow, overview } from './memory-resource-nodes';

/**
 * «Ресурси · Огляд»: плашка тиску, три смужки-акордеони (процесор, памʼять, своп) і хто найбільше їсть. Лише структура: рівень тиску
 * — стейт `memory.live`, усе інше — джерело даних `memory.overview`, частину обирає `query.part`. Смужки і графіки будує
 * `memory-resource-nodes`, ті самі, що на сторінці ресурсу.
 */
export function buildMemoryPage(ctx: ModulePagesContext): UiPage {
  return {
    id: MEMORY_PAGE,
    module: MEMORY_MODULE,
    title: 'Ресурси',
    icon: { symbol: 'memorychip', tone: 'yellow' },
    group: 'modules',
    children: [
      {
        id: 'pressure',
        type: 'notice',
        variant: 'warn',
        text: '',
        show: showUnless('memory.live.pressure', 'normal', 'none'),
        data: overview('notice'),
      },
      {
        id: 'now',
        type: 'section',
        title: 'Зараз',
        children: [
          {
            id: 'no-data',
            type: 'row',
            label: 'Немає даних',
            hint: 'Сервер ще не отримав заміру памʼяті',
            show: showWhen('memory.live.pressure', 'none'),
          },
          // Кожна смужка — акордеон: розгорнута показує графік ресурсу і «Деталі» на його сторінку.
          ...MEMORY_RESOURCE_KINDS.map((kind) => memoryResourceRow(kind, memoryResourceExpand(kind))),
        ],
      },
      ...memoryTopSections(ctx),
    ],
  };
}

/** «Найбільше їдять»: фільтр і список програм; на огляді й на сторінці процесора. */
export function memoryTopSections(ctx: ModulePagesContext): UiNode[] {
  return [
    {
      id: 'top',
      type: 'section',
      title: 'Найбільше їдять',
      // Фільтр окремим блоком над списком: що показано і скільки сховано видно одразу.
      children: [ctx.settingNode(MEMORY_SETTING.topCount), ctx.settingNode(MEMORY_SETTING.topMin)],
    },
    {
      id: 'top.items',
      type: 'section',
      footer: 'Програма рахується разом зі своїми процесами. Самого MaControl закрити не можна.',
      children: topNodes(),
    },
  ];
}


/** Обидва клієнти перемикають список і коло. Дані карток залежать від клієнта. */
function topNodes(): UiNode[] {
  return [
    {
      id: 'top.view',
      type: 'tabs',
      tabs: [
        {
          id: 'list',
          label: 'Список',
          children: [
            topItems('web'),
            topItems('mac'),
            allItems('web'),
            allItems('mac'),
          ],
        },
        {
          id: 'donut',
          label: 'Коло',
          children: [
            {
              id: 'top.donut',
              type: 'donut',
              slices: [],
              data: overview('top.donut'),
              restLabel: 'Вільно',
            },
          ],
        },
      ],
    },
  ];
}

/** Порядок списку обирає клієнт: фільтр (скільки і від якого розміру) рахує сервер. */
export const TOP_SORTING: UiSorting = {
  multi: true,
  fields: [
    { label: 'Розмір', by: 'data.bytes', order: 'desc' },
    { label: 'Процесор', by: 'data.cpu', order: 'desc' },
    { label: 'Назва', by: 'title', order: 'asc' },
    { label: 'Час роботи', by: 'data.uptime', order: 'desc' },
    { label: 'Процеси', by: 'data.processes', order: 'desc' },
  ],
};

/**
 * Порядок списків процесів (сторінки програми й групи): за памʼяттю, процесором чи назвою, напрямок на вибір.
 * Рядок «Інші» без `data`, тож завжди внизу.
 */
export const PROCESS_SORTING: UiSorting = {
  fields: [
    { label: 'Памʼять', by: 'data.bytes', order: 'desc' },
    { label: 'Процесор', by: 'data.cpu', order: 'desc' },
    { label: 'Назва', by: 'label', order: 'asc' },
  ],
};

/** Список програм «Найбільше їдять»: web отримує всі програми й `limit`, порядок обирає клієнт (`TOP_SORTING`); Mac — топ за памʼяттю. */
export function topItems(scope: 'web' | 'mac', idPrefix = 'top.list', part = 'top'): UiItems {
  return {
    id: scope === 'web' ? idPrefix : `${idPrefix}.mac`,
    type: 'items',
    scope,
    items: [],
    empty: 'Немає даних',
    missing: { text: 'Ще немає заміру памʼяті: воркер пришле його за кілька секунд' },
    ...(scope === 'web' ? { sorting: TOP_SORTING, search: { by: ['title'], placeholder: 'Програма' } } : {}),
    data: overview(`${part}.${scope}`),
  };
}

/** «Усі програми ›» під «Найбільше їдять»: один рядок, без сортування й пошуку. */
function allItems(scope: 'web' | 'mac'): UiItems {
  return { id: scope === 'web' ? 'top.all' : 'top.all.mac', type: 'items', scope, items: [], data: overview(`top.all.${scope}`) };
}
