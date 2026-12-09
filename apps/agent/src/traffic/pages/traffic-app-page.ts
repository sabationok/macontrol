import { defineProps } from '@macontrol/contracts';
import type { UiChart, UiList, UiPage, UiRow } from '@macontrol/contracts';
import { TRAFFIC_LIMIT_OFF, TRAFFIC_LIMIT_OPTIONS, TRAFFIC_MODULE, TRAFFIC_PAGE, trafficAppKey, trafficAppPage } from '../constants/traffic';
import type { TrafficAppLimitEntity } from '../entities/traffic-app-limit.entity';

/**
 * Сторінка програми з «Програми сьогодні» (`traffic-app-<key>`): плитки дня з порівнянням з учора, ліміт на день,
 * графік «Статистика» за періоди і поділ на дорогі / безкоштовні мережі. Детальна, лише web. Цифри — з
 * `live.traffic.app.<key>.*`, тож новий звіт сторінку не перебудовує; ліміт — структура (з SQLite).
 */
export function buildTrafficAppPage(name: string, limit: TrafficAppLimitEntity | null): UiPage {
  const id = trafficAppPage(name);
  const live = (field: string) => `live.traffic.app.${trafficAppKey(name)}.${field}` as const;
  const value = limit ? String(limit.limitMb) : TRAFFIC_LIMIT_OFF;
  const options = TRAFFIC_LIMIT_OPTIONS.some((option) => option.value === value) ? TRAFFIC_LIMIT_OPTIONS : [...TRAFFIC_LIMIT_OPTIONS, { value, label: `${value} МБ / день` }];
  return {
    id,
    module: TRAFFIC_MODULE,
    title: name,
    icon: { symbol: 'arrow.up.arrow.down', tone: 'green' },
    group: 'modules',
    parent: TRAFFIC_PAGE,
    detail: true,
    scope: 'web',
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
            control: { type: 'select', value, options, action: { module: TRAFFIC_MODULE, name: 'setAppLimit', params: { app: name } } },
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
