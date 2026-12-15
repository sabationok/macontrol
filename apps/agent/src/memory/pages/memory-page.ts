import { showUnless, showWhen } from '@macontrol/contracts';
import type { UiDataSpec, UiItems, UiNode, UiPage, UiSorting } from '@macontrol/contracts';
import { MEMORY_MODULE, MEMORY_PAGE, memoryDataSource } from '../constants/memory';
import type { ModulePagesContext } from '../../modules/types/mac-module';
import { MEMORY_SETTING } from '../constants/memory-settings';

/**
 * «Памʼять · Огляд»: тиск, зайнято / своп, стиснуто і хто найбільше їсть. Лише структура: рівень тиску — стейт `memory.live`,
 * усе інше (плашка, смужки, програми списком і колом) — джерело даних `memory.overview`, частину обирає `query.part`.
 */
export function buildMemoryPage(ctx: ModulePagesContext): UiPage {
  return {
    id: MEMORY_PAGE,
    module: MEMORY_MODULE,
    title: 'Памʼять',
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
        children: [ctx.settingNode(MEMORY_SETTING.topCount), ctx.settingNode(MEMORY_SETTING.topMin), topMore()],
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

/** «ще N сховано фільтром» під фільтром; без схованих рядка немає. */
function topMore(): UiNode {
  return {
    id: 'top.more',
    type: 'row',
    label: '',
    // Джерело дає `null`, коли нічого не сховано: вузол без значення не малюється.
    data: overview('top.more'),
  };
}

/**
 * Web: «Список | Коло», картка й шматок кола відкривають сторінку програми. Mac кола не малює: простий список (scope
 * mac), картка так само відкриває сторінку програми.
 */
function topNodes(): UiNode[] {
  return [
    {
      id: 'top.view',
      type: 'tabs',
      scope: 'web',
      tabs: [
        { id: 'list', label: 'Список', children: [topItems('web')] },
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
    topItems('mac'),
  ];
}

/** Порядок списку обирає клієнт: фільтр (скільки і від якого розміру) рахує сервер. */
const TOP_SORTING: UiSorting = {
  multi: true,
  fields: [
    { label: 'Розмір', by: 'data.bytes', order: 'desc' },
    { label: 'Назва', by: 'title', order: 'asc' },
    { label: 'Час роботи', by: 'data.uptime', order: 'desc' },
    { label: 'Процеси', by: 'data.processes', order: 'desc' },
  ],
};

function topItems(scope: 'web' | 'mac'): UiItems {
  return {
    id: scope === 'web' ? 'top.list' : 'top.list.mac',
    type: 'items',
    ...(scope === 'mac' ? { scope } : {}),
    items: [],
    empty: 'Немає даних',
    missing: { text: 'Ще немає заміру памʼяті: воркер пришле його за кілька секунд' },
    ...(scope === 'web' ? { sorting: TOP_SORTING, search: { by: ['title'], placeholder: 'Програма' } } : {}),
    data: overview(`top.${scope}`),
  };
}
