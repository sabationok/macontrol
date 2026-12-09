import { defineProps } from '@macontrol/contracts';
import type { UiChart, UiDonut, UiList, UiPage, UiRow } from '@macontrol/contracts';
import type { MemoryClosePolicy } from '../types/memory-view.types';
import { memoryCloseAction } from './memory-page';
import { MEMORY_MODULE, MEMORY_PAGE, memoryAppPage } from '../constants/memory';
import type { MemoryApp } from '../types/memory-sample.types';

/**
 * Сторінка програми з «Найбільше їдять» (`memory-app-<key>`): разом, найбільший процес і процеси групами — списком
 * або колом. Детальна: не в меню й не у вкладках, крихти після «Огляду». Лише web, поки Mac-аппка не вміє.
 * Цифри й групи з `live.memory.apps.<key>.*`, тож новий замір сторінку не перебудовує.
 */
export function buildMemoryAppPage(app: MemoryApp, close: MemoryClosePolicy): UiPage {
  const closable = !app.self && app.bundlePath !== null;
  const live = (field: string) => `live.memory.apps.${app.key}.${field}` as const;
  return {
    id: memoryAppPage(app.key),
    module: MEMORY_MODULE,
    title: app.title,
    icon: { symbol: 'memorychip', tone: 'yellow' },
    group: 'modules',
    parent: MEMORY_PAGE,
    detail: true,
    scope: 'web',
    children: [
      {
        id: `${memoryAppPage(app.key)}-now`,
        type: 'section',
        title: 'Зараз',
        kind: 'summary',
        ...(closable ? { actions: [memoryCloseAction(app, close)] } : {}),
        children: [
          { id: `${memoryAppPage(app.key)}-total`, type: 'row', label: 'Займає', unit: 'ГБ', bind: defineProps<UiRow>({ value: live('tile.bytes') }) },
          { id: `${memoryAppPage(app.key)}-processes`, type: 'row', label: 'Процеси', bind: defineProps<UiRow>({ value: live('tile.processes') }) },
          { id: `${memoryAppPage(app.key)}-uptime`, type: 'row', label: 'Працює', unit: 'год', bind: defineProps<UiRow>({ value: live('tile.uptime') }) },
        ],
      },
      {
        id: `${memoryAppPage(app.key)}-stats`,
        type: 'chart',
        title: 'Статистика',
        unit: 'minute',
        points: [],
        format: 'number',
        tone: 'yellow',
        bind: defineProps<UiChart>({ periods: live('stats') }),
      },
      {
        id: `${memoryAppPage(app.key)}-groups`,
        type: 'section',
        title: 'Процеси',
        footer: app.title === 'node' ? 'node, bun і deno — за проєктом: папкою, з якої запущено процес.' : 'Процеси з однією назвою — разом.',
        children: [
          {
            id: `${memoryAppPage(app.key)}-view`,
            type: 'tabs',
            tabs: [
              {
                id: 'list',
                label: 'Список',
                children: [{ id: `${memoryAppPage(app.key)}-list`, type: 'list', items: [], empty: 'Воркер ще не прислав процеси', bind: defineProps<UiList>({ items: live('groups') }) }],
              },
              {
                id: 'donut',
                label: 'Коло',
                children: [
                  {
                    id: `${memoryAppPage(app.key)}-donut`,
                    type: 'donut',
                    slices: [],
                    bind: defineProps<UiDonut>({ slices: live('slices'), center: live('total'), caption: live('totalHint') }),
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
