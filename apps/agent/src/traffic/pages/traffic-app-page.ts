import { defineProps, defineValueBind } from '@macontrol/contracts';
import type { UiChart, UiList, UiPage, UiPageInfo, UiRow } from '@macontrol/contracts';
import { TRAFFIC_APP_PAGE, TRAFFIC_APP_PARAMS, TRAFFIC_LIMIT_OFF, TRAFFIC_LIMIT_OPTIONS, TRAFFIC_MODULE, TRAFFIC_PAGE, trafficAppLimitDict } from '../constants/traffic';

/** Шлях живого значення програми з роуту: `live.traffic.app.{key}.<поле>`. */
const live = (field: string) => `live.traffic.app.{key}.${field}` as const;

/**
 * Шаблон сторінки програми з «Програми сьогодні» (`traffic-app/<key>`): плитки дня з порівнянням з учора, ліміт на
 * день, графік «Статистика» за періоди і поділ на дорогі / безкоштовні мережі. Один на всі програми, збирається раз:
 * назва, цифри й ліміт — зі стейту за ключем з роуту (`live.traffic.app.<key>.*`, варіанти — довідник
 * `traffic.appLimit.<key>`), тож програма, що зʼявилась після старту, теж має сторінку. Детальна, лише web.
 */
export function buildTrafficAppPage(): UiPage {
  const id = TRAFFIC_APP_PAGE;
  return {
    id,
    module: TRAFFIC_MODULE,
    title: 'Програма',
    icon: { symbol: 'arrow.up.arrow.down', tone: 'green' },
    group: 'modules',
    parent: TRAFFIC_PAGE,
    detail: true,
    scope: 'web',
    params: [...TRAFFIC_APP_PARAMS],
    bind: defineProps<UiPageInfo>({ title: live('name') }),
    children: [
      {
        id: `${id}-today`,
        type: 'section',
        kind: 'summary',
        title: 'Сьогодні',
        children: [
          { id: `${id}-in`, type: 'row', label: 'Прийнято', bind: defineProps<UiRow>({ value: live('in'), unit: live('inUnit'), compare: live('inCompare') }) },
          { id: `${id}-out`, type: 'row', label: 'Віддано', bind: defineProps<UiRow>({ value: live('out'), unit: live('outUnit'), compare: live('outCompare') }) },
          { id: `${id}-costly`, type: 'row', label: 'Дорогі мережі', bind: defineProps<UiRow>({ value: live('costly'), unit: live('costlyUnit'), compare: live('costlyCompare') }) },
        ],
      },
      {
        id: `${id}-limit`,
        type: 'section',
        title: 'Ліміт',
        footer: 'Діє на дорогих мережах, коли увімкнено економ-режим.',
        children: [
          {
            id: `${id}-limit-day`,
            type: 'row',
            label: 'На день',
            control: { type: 'select', value: TRAFFIC_LIMIT_OFF, options: TRAFFIC_LIMIT_OPTIONS, action: { module: TRAFFIC_MODULE, name: 'setAppLimit', params: { key: '{key}' } } },
            dict: { options: `${TRAFFIC_MODULE}.${trafficAppLimitDict('{key}')}` },
            bind: defineValueBind(live('limit')),
          },
        ],
      },
      {
        id: `${id}-stats`,
        type: 'chart',
        title: 'Статистика',
        unit: 'hour',
        points: [],
        format: 'bytes',
        tone: 'green',
        bind: defineProps<UiChart>({ periods: live('stats') }),
      },
      {
        id: `${id}-nets`,
        type: 'section',
        title: 'Мережі',
        footer: 'Сьогодні. Окремо по кожній мережі лічильник поки не рахує.',
        children: [{ id: `${id}-nets-list`, type: 'list', items: [], bind: defineProps<UiList>({ items: live('nets') }) }],
      },
    ],
  };
}
