import { defineProps } from '@macontrol/contracts';
import type { UiDonut, UiList, UiPage, UiPageInfo, UiRow } from '@macontrol/contracts';
import { MEMORY_APP_PAGE, MEMORY_GROUP_PAGE, MEMORY_GROUP_PARAMS, MEMORY_MODULE } from '../constants/memory';

const live = (field: string) => `live.memory.apps.{key}.group.{group}.${field}` as const;

/**
 * Шаблон сторінки групи процесів програми (`memory-app-group/<key>/<group>`): разом, сам застосунок проти обгорток і
 * вочерів, далі процеси списком або колом. Однакові обгортки — один рядок з лічильником. Збирається раз; назва й
 * цифри — з `live.memory.apps.<key>.group.<group>.*` за параметрами роуту. Лише web, як і сторінка програми.
 */
export function buildMemoryGroupPage(): UiPage {
  const id = MEMORY_GROUP_PAGE;
  return {
    id,
    module: MEMORY_MODULE,
    title: 'Група',
    icon: { symbol: 'memorychip', tone: 'yellow' },
    group: 'modules',
    parent: MEMORY_APP_PAGE,
    detail: true,
    scope: 'web',
    params: [...MEMORY_GROUP_PARAMS],
    bind: defineProps<UiPageInfo>({ title: live('title') }),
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
