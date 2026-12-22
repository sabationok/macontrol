import { defineProps } from '@macontrol/contracts';
import type { UiDataSpec, UiNode, UiPage, UiPageInfo } from '@macontrol/contracts';
import { PROCESS_SORTING } from './memory-page';
import { MEMORY_APP_PAGE, MEMORY_APP_PARAMS, MEMORY_DATA, MEMORY_MODULE, MEMORY_PAGE, memoryDataSource, type MemoryDataName } from '../constants/memory';

/** Довідник дій сторінки програми в модулі (`dicts()`): `app.<key>` — «Закрити…» з назвою, якщо програму можна закрити. */
export const MEMORY_APP_DICT = (key: string) => `app.${key}`;

/** Дані частини сторінки: джерело `memory.app` чи `memory.group`, частину обирає запит; `key` (і `group`) — з фільтра сторінки. */
export const memoryData = (name: MemoryDataName, part: string): UiDataSpec => ({ source: memoryDataSource(name), query: { part } });

/** Плитки й графік «Зараз» сторінки програми або групи: однакові, різниться лише джерело. */
export function memorySummaryNodes(source: MemoryDataName, actions?: string, withCpu = false): UiNode[] {
  return [
    {
      id: 'now',
      type: 'section',
      title: 'Зараз',
      kind: 'summary',
      ...(actions ? { actions: [], dict: { actions } } : {}),
      children: [
        { id: 'total', type: 'row', label: 'Займає', unit: 'ГБ', data: memoryData(source, 'tile.bytes') },
        { id: 'processes', type: 'row', label: 'Процеси', data: memoryData(source, 'tile.processes') },
        ...(withCpu ? [{ id: 'cpu', type: 'row' as const, label: 'Процесор', show: { path: 'memory.view.cpu.{key}', when: ['yes'] }, data: memoryData(source, 'tile.cpu') }] : []),
        { id: 'uptime', type: 'row', label: 'Працює', unit: 'год', data: memoryData(source, 'tile.uptime') },
      ],
    },
    {
      id: 'stats',
      type: 'chart',
      title: 'Статистика',
      unit: 'minute',
      points: [],
      format: 'number',
      tone: 'yellow',
      // Періоди (година · доба · тиждень) перемикає сам графік: окремого фільтра періоду немає.
      data: memoryData(source, 'stats'),
    },
  ];
}

/** Статистика програми: чистий клієнтський перемикач «Памʼять» | «Процесор» (без `setting`), два графіки з тими самими періодами. Перемикач — перший у блоці. */
function memoryAppStatsSection(): UiNode {
  return {
    id: 'stats.section',
    type: 'section',
    title: 'Статистика',
    children: [
      {
        id: 'stats.view',
        type: 'tabs',
        value: 'memory',
        tabs: [
          { id: 'memory', label: 'Памʼять', children: [{ id: 'stats', type: 'chart', title: 'Памʼять', unit: 'minute', points: [], format: 'number', tone: 'yellow', data: memoryData('app', 'stats') }] },
          { id: 'cpu', label: 'Процесор', children: [{ id: 'stats.cpu', type: 'chart', title: 'Процесор', unit: 'minute', points: [], format: 'percent', tone: 'accent', data: memoryData('app', 'stats.cpu') }] },
        ],
      },
    ],
  };
}

/**
 * Шаблон сторінки програми з «Найбільше їдять» (`memory-app/<key>`): разом, найбільший процес і процеси групами —
 * списком або колом. Один на всі програми, збирається раз: назва зі стейту (`memory.view.names`), цифри, групи, підпис — з даних, «Закрити…» з довідника, за
 * ключем з роуту (джерело `memory.app`, довідник `memory.app.<key>`), тож програма, що зʼявилась після старту,
 * теж має сторінку. Детальна: не в меню й не у вкладках, крихти після «Огляду». Mac-аппка кола не малює: там лише список.
 */
export function buildMemoryAppPage(): UiPage {
  const id = MEMORY_APP_PAGE;
  return {
    id,
    module: MEMORY_MODULE,
    title: 'Програма',
    icon: { symbol: 'memorychip', tone: 'yellow' },
    group: 'modules',
    parent: MEMORY_PAGE,
    detail: true,
    params: [...MEMORY_APP_PARAMS],
    filter: { key: '{key}' },
    bind: defineProps<UiPageInfo>({ title: 'memory.view.names.{key}.title' }),
    children: [
      ...memorySummaryNodes(MEMORY_DATA.app, `${MEMORY_MODULE}.${MEMORY_APP_DICT('{key}')}`, true).filter((node) => node.id !== 'stats'),
      memoryAppStatsSection(),
      {
        id: 'groups',
        type: 'section',
        title: 'Процеси',
        footer: 'Процеси з однією назвою — разом.',
        data: memoryData('app', 'groups.footer'),
        children: [
          {
            id: 'view',
            type: 'tabs',
            tabs: [
              {
                id: 'list',
                label: 'Список',
                children: [{ id: 'groups.list', type: 'list', items: [], sorting: PROCESS_SORTING, empty: 'Воркер ще не прислав процеси', data: memoryData('app', 'groups.list') }],
              },
              {
                id: 'donut',
                label: 'Коло',
                children: [
                  {
                    id: 'groups.donut',
                    type: 'donut',
                    slices: [],
                    data: memoryData('app', 'groups.donut'),
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
}
