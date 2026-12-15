import { defineProps } from '@macontrol/contracts';
import type { UiPage, UiPageInfo } from '@macontrol/contracts';
import { MEMORY_APP_PAGE, MEMORY_DATA, MEMORY_GROUP_PAGE, MEMORY_GROUP_PARAMS, MEMORY_MODULE } from '../constants/memory';
import { memoryData, memorySummaryNodes } from './memory-app-page';

/**
 * Шаблон сторінки групи процесів програми (`memory-app-group/<key>/<group>`): плитки, статистика, сам застосунок і
 * вочерів, далі процеси списком або колом. Однакові обгортки — один рядок з лічильником. Збирається раз; назва зі
 * стейту (`memory.view.names`), цифри — з джерела `memory.group` за параметрами роуту. Mac-аппка кола не малює: там лише список.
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
    params: [...MEMORY_GROUP_PARAMS],
    filter: { key: '{key}', group: '{group}' },
    bind: defineProps<UiPageInfo>({ title: 'memory.view.names.{key}.groups.{group}' }),
    children: [
      ...memorySummaryNodes(MEMORY_DATA.group),
      {
        id: 'parts',
        type: 'section',
        title: 'Склад',
        children: [
          { id: 'own', type: 'row', label: 'Сам застосунок', data: memoryData('group', 'own') },
          { id: 'tooling', type: 'row', label: 'Обгортки й вочери', data: memoryData('group', 'tooling') },
        ],
      },
      {
        id: 'processes',
        type: 'section',
        title: 'Процеси',
        footer: 'Однакові обгортки (pnpm) — одним рядком з кількістю. Папка — відносно кореня проєкту.',
        children: [
          {
            id: 'view',
            type: 'tabs',
            scope: 'web',
            tabs: [
              { id: 'list', label: 'Список', children: [{ id: 'processes.list', type: 'list', items: [], empty: 'Воркер ще не прислав процеси', data: memoryData('group', 'processes.list') }] },
              { id: 'donut', label: 'Коло', children: [{ id: 'processes.donut', type: 'donut', slices: [], data: memoryData('group', 'processes.donut') }] },
            ],
          },
          { id: 'processes.list.mac', type: 'list', scope: 'mac', items: [], empty: 'Воркер ще не прислав процеси', data: memoryData('group', 'processes.list') },
        ],
      },
    ],
  };
}
