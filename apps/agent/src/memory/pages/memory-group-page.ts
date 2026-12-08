import { defineProps } from '@macontrol/contracts';
import type { UiDonut, UiList, UiPage, UiRow } from '@macontrol/contracts';
import { MEMORY_MODULE, memoryAppPage, memoryGroupPage } from '../constants/memory';
import type { MemoryApp, MemoryGroup } from '../types/memory-sample.types';

/**
 * Сторінка групи процесів програми (`memory-app-<app>--<group>`): разом, сам застосунок проти обгорток і вочерів,
 * далі процеси списком або колом. Однакові обгортки — один рядок з лічильником. Цифри з
 * `live.memory.apps.<app>.group.<group>.*`. Лише web, як і сторінка програми.
 */
export function buildMemoryGroupPage(app: MemoryApp, group: MemoryGroup): UiPage {
  const id = memoryGroupPage(app.key, group.key);
  const live = (field: string) => `live.memory.apps.${app.key}.group.${group.key}.${field}` as const;
  return {
    id,
    module: MEMORY_MODULE,
    title: group.title,
    icon: { symbol: 'memorychip', tone: 'yellow' },
    group: 'modules',
    parent: memoryAppPage(app.key),
    detail: true,
    scope: 'web',
    children: [
      {
        id: `${id}-now`,
        type: 'section',
        title: 'Зараз',
        children: [
          { id: `${id}-total`, type: 'row', label: 'Разом', bind: defineProps<UiRow>({ value: live('total'), hint: live('totalHint') }) },
          { id: `${id}-own`, type: 'row', label: 'Сам застосунок', bind: defineProps<UiRow>({ value: live('own'), hint: live('ownHint') }) },
          { id: `${id}-tooling`, type: 'row', label: 'Обгортки й вочери', bind: defineProps<UiRow>({ value: live('tooling'), hint: live('toolingHint') }) },
        ],
      },
      {
        id: `${id}-processes`,
        type: 'section',
        title: 'Процеси',
        footer: 'Однакові обгортки (pnpm, dev-dashboard) — одним рядком з кількістю. Папка — відносно кореня проєкту.',
        children: [
          {
            id: `${id}-view`,
            type: 'tabs',
            tabs: [
              { id: 'list', label: 'Список', children: [{ id: `${id}-list`, type: 'list', items: [], empty: 'Воркер ще не прислав процеси', bind: defineProps<UiList>({ items: live('items') }) }] },
              { id: 'donut', label: 'Коло', children: [{ id: `${id}-donut`, type: 'donut', slices: [], bind: defineProps<UiDonut>({ slices: live('slices'), center: live('total'), caption: live('totalHint') }) }] },
            ],
          },
        ],
      },
    ],
  };
}
