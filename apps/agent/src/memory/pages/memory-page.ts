import { showUnless, showWhen } from '@macontrol/contracts';
import type { UiDataSpec, UiItems, UiNode, UiPage, UiSorting } from '@macontrol/contracts';
import { MEMORY_CPU_ALERT_PERCENT, MEMORY_CPU_HIGH_PERCENT, MEMORY_MODULE, MEMORY_PAGE, memoryDataSource } from '../constants/memory';
import type { ModulePagesContext } from '../../modules/types/mac-module';
import { MEMORY_SETTING } from '../constants/memory-settings';

/**
 * «Ресурси · Огляд»: процесор, тиск, зайнято / своп, стиснуто і хто найбільше їсть. Лише структура: рівень тиску — стейт `memory.live`,
 * усе інше (плашка, смужки, програми списком і колом) — джерело даних `memory.overview`, частину обирає `query.part`.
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
            id: 'now.view',
            type: 'tabs',
            // Чистий перемикач вигляду на клієнті: без `setting`, сервер його вибору не знає.
            value: 'bars',
            tabs: [
              {
                id: 'bars',
                label: 'Смужки',
                children: [
                  {
                    id: 'no-data',
                    type: 'row',
                    label: 'Немає даних',
                    hint: 'Сервер ще не отримав заміру памʼяті',
                    show: showWhen('memory.live.pressure', 'none'),
                  },
                  {
                    id: 'cpu',
                    type: 'progress',
                    label: 'Процесор',
                    icon: { symbol: 'cpu', tone: 'accent' },
                    value: 0,
                    max: 100,
                    tone: 'green',
                    warnAt: MEMORY_CPU_HIGH_PERCENT,
                    alertAt: MEMORY_CPU_ALERT_PERCENT,
                    // Процесор не залежить від тиску памʼяті: рядок живе, поки є звіт процесора.
                    data: overview('cpu'),
                  },
                  {
                    id: 'used',
                    type: 'progress',
                    label: 'Зайнято',
                    icon: { symbol: 'memorychip', tone: 'yellow' },
                    value: 0,
                    max: 1,
                    tone: 'green',
                    warnAt: 0.75,
                    alertAt: 0.9,
                    show: showUnless('memory.live.pressure', 'none'),
                    data: overview('used'),
                  },
                  {
                    id: 'swap',
                    type: 'progress',
                    label: 'Своп на диску',
                    icon: { symbol: 'internaldrive', tone: 'orange' },
                    hint: 'macOS скидає на диск те, що не влазить у памʼять',
                    value: 0,
                    max: 1,
                    tone: 'green',
                    warnAt: 0.7,
                    alertAt: 0.85,
                    show: showUnless('memory.live.pressure', 'none'),
                    data: overview('swap'),
                  },
                ],
              },
              {
                id: 'chart',
                label: 'Графік',
                children: [
                  {
                    id: 'total.stats',
                    type: 'chart',
                    title: 'Уся памʼять',
                    unit: 'minute',
                    points: [],
                    format: 'number',
                    tone: 'yellow',
                    // Періоди (година · день · тиждень) перемикає сам графік; дані — окрема частина джерела.
                    data: overview('total.stats'),
                  },
                ],
              },
            ],
          },
          {
            id: 'compressed',
            type: 'row',
            label: 'Стиснуто',
            show: showUnless('memory.live.pressure', 'none'),
            data: overview('compressed'),
          },
        ],
      },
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
    ],
  };
}

/** Дані частини огляду: одне джерело, частину обирає запит. */
const overview = (part: string): UiDataSpec => ({ source: memoryDataSource('overview'), query: { part } });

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
            {
              // Вкладки всередині вкладки не можна, тож перемикач порядку живе у власній секції.
              id: 'top.sort.section',
              type: 'section',
              children: [
                {
                  // Чистий перемикач порядку на клієнті («Памʼять / Процесор»): без `setting`, сервер його вибору не знає.
                  id: 'top.sort',
                  type: 'tabs',
                  value: 'memory',
                  tabs: [
                    { id: 'memory', label: 'Памʼять', children: [topItems('web', 'memory'), topItems('mac', 'memory')] },
                    { id: 'cpu', label: 'Процесор', children: [topItems('web', 'cpu'), topItems('mac', 'cpu')] },
                  ],
                },
              ],
            },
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

/** Початковий порядок вкладки «Процесор»: за процесором, далі за розміром. */
export const TOP_SORTING_BY_CPU: UiSorting = { ...TOP_SORTING, initial: [{ by: 'data.cpu', order: 'desc' }] };

/** Список програм: `by` — яким топом він наповнений (за памʼяттю чи за процесором). */
export function topItems(scope: 'web' | 'mac', by: 'memory' | 'cpu', idPrefix = 'top.list', part = 'top'): UiItems {
  const infix = by === 'cpu' ? '.cpu' : '';
  return {
    id: scope === 'web' ? `${idPrefix}${infix}` : `${idPrefix}${infix}.mac`,
    type: 'items',
    scope,
    items: [],
    empty: 'Немає даних',
    missing: { text: 'Ще немає заміру памʼяті: воркер пришле його за кілька секунд' },
    ...(scope === 'web' ? { sorting: by === 'cpu' ? TOP_SORTING_BY_CPU : TOP_SORTING, search: { by: ['title'], placeholder: 'Програма' } } : {}),
    data: overview(`${part}${infix}.${scope}`),
  };
}

/** «Усі програми ›» під «Найбільше їдять»: один рядок, без сортування й пошуку. */
function allItems(scope: 'web' | 'mac'): UiItems {
  return { id: scope === 'web' ? 'top.all' : 'top.all.mac', type: 'items', scope, items: [], data: overview(`top.all.${scope}`) };
}
