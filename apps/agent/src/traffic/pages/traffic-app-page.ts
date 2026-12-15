import { defineProps, defineValueBind } from '@macontrol/contracts';
import type { UiPage, UiPageInfo } from '@macontrol/contracts';
import { TRAFFIC_APP_PAGE, TRAFFIC_APP_PARAMS, TRAFFIC_LIMIT_DISABLED, TRAFFIC_LIMIT_OPTIONS, TRAFFIC_MODULE, TRAFFIC_PAGE, trafficAppLimitDict } from '../constants/traffic';
import { trafficData } from '../helpers/traffic-data';

/** Шлях рядка програми з роуту у стейті: `traffic.view.app.{key}.<поле>` (лише назва й ліміт). */
const view = (field: string) => `traffic.view.app.{key}.${field}` as const;

/**
 * Шаблон сторінки програми з «Програми сьогодні» (`traffic-app/<key>`): плитки дня з порівнянням з учора, ліміт на
 * день, графік «Статистика» за періоди і поділ на дорогі / безкоштовні мережі. Один на всі програми, збирається раз:
 * назва й ліміт — зі стейту за ключем з роуту (`traffic.view.app.<key>.*`, варіанти — довідник
 * `traffic.appLimit.<key>`), цифри й графік — з джерела `traffic.app` за `key` з фільтра сторінки, тож програма, що зʼявилась після старту, теж має сторінку. Детальна: не в меню й не у вкладках.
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
    params: [...TRAFFIC_APP_PARAMS],
    filter: { key: '{key}' },
    bind: defineProps<UiPageInfo>({ title: view('name') }),
    children: [
      {
        id: 'today',
        type: 'section',
        kind: 'summary',
        title: 'Сьогодні',
        children: [
          { id: 'in', type: 'row', label: 'Прийнято', data: trafficData('app', 'in') },
          { id: 'out', type: 'row', label: 'Віддано', data: trafficData('app', 'out') },
          { id: 'costly', type: 'row', label: 'Дорогі мережі', data: trafficData('app', 'costly') },
        ],
      },
      {
        id: 'limit',
        type: 'section',
        title: 'Ліміт',
        footer: 'Діє на дорогих мережах, коли увімкнено економ-режим.',
        children: [
          {
            id: 'limit.day',
            type: 'row',
            label: 'На день',
            control: { type: 'select', value: TRAFFIC_LIMIT_DISABLED, options: TRAFFIC_LIMIT_OPTIONS, action: { module: TRAFFIC_MODULE, name: 'setAppLimit', params: { key: '{key}' } } },
            dict: { options: `${TRAFFIC_MODULE}.${trafficAppLimitDict('{key}')}` },
            bind: defineValueBind(view('limit')),
          },
        ],
      },
      {
        id: 'stats',
        type: 'chart',
        title: 'Статистика',
        unit: 'hour',
        points: [],
        format: 'bytes',
        tone: 'green',
        data: trafficData('app', 'stats'),
      },
      {
        id: 'nets',
        type: 'section',
        title: 'Мережі',
        footer: 'Сьогодні. Окремо по кожній мережі лічильник поки не рахує.',
        children: [{ id: 'nets.list', type: 'list', items: [], data: trafficData('app', 'nets') }],
      },
    ],
  };
}
