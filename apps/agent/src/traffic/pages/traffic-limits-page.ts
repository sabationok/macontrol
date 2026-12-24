import { showWhen } from '@macontrol/contracts';
import type { UiNode, UiPage } from '@macontrol/contracts';
import type { ModuleContext } from '../../modules/types/module-manifest';
import { TRAFFIC_ALERT_AT, TRAFFIC_LIMIT_OPTIONS, TRAFFIC_LIMITS_PAGE, TRAFFIC_MODULE, TRAFFIC_WARN_AT } from '../constants/traffic';
import { TRAFFIC_COSTLY_LIMIT_KEY, TRAFFIC_ECONOMY_KEY, TRAFFIC_ECONOMY_WHEN_KEY } from '../constants/traffic-settings';
import type { TrafficAppLimitEntity } from '../entities/traffic-app-limit.entity';
import { trafficData } from '../helpers/traffic-data';
import { trafficLimitKey } from '../helpers/traffic-view';


/** Вибір розміру ліміту: значення з наших варіантів, а власне (з форми) — окремим пунктом, щоб select його показав. */
function limitOptions(limitMb: number) {
  const known = TRAFFIC_LIMIT_OPTIONS.some((option) => option.value === String(limitMb));
  return known ? TRAFFIC_LIMIT_OPTIONS : [...TRAFFIC_LIMIT_OPTIONS, { value: String(limitMb), label: `${limitMb} МБ / день` }];
}

function limitRows(limit: TrafficAppLimitEntity): UiNode[] {
  const key = trafficLimitKey(limit);
  return [
    // Статус «використано з ліміту» у рядка був цифрою в стейті; тепер його каже смуга нижче (`valueLabel` і тон). TODO(4б.5): `UiItem.data` збігається з `UiNodeBase.data`, тож джерело на item неможливе до перейменування.
    {
      id: key,
      type: 'item',
      title: limit.app,
      control: {
        type: 'select',
        value: String(limit.limitMb),
        options: limitOptions(limit.limitMb),
        action: { module: TRAFFIC_MODULE, name: 'setLimit', params: { id: limit.id } },
      },
    },
    {
      id: `${key}-used`,
      type: 'progress',
      label: `${limit.app} сьогодні`,
      value: 0,
      max: limit.limitMb,
      warnAt: TRAFFIC_WARN_AT,
      alertAt: TRAFFIC_ALERT_AT,
      tone: 'green',
      data: trafficData('limits', 'used', { id: String(limit.id) }),
    },
  ];
}

/**
 * «Трафік → Ліміти»: економ-режим, ліміт дорогих мереж і ліміти програм. Рядки лімітів — структура (з SQLite), їх
 * використання — з джерел `traffic.limits` і `traffic.overview`.
 */
export function buildTrafficLimitsPage(ctx: ModuleContext, limits: TrafficAppLimitEntity[]): UiPage {
  return {
    id: TRAFFIC_LIMITS_PAGE,
    module: TRAFFIC_MODULE,
    title: 'Ліміти',
    icon: { symbol: 'leaf.fill', tone: 'green' },
    group: 'modules',
    children: [
      {
        id: 'economy',
        type: 'section',
        title: 'Економ-режим',
        // TODO(worker): текст про паузу програм — коли власник вирішить, що робить пауза (див. нотатку traffic-module).
        footer: 'Поки що режим лише рахує ліміти й показує, де їх перевищено: пауза програм чекає на воркер MaControl.',
        children: [ctx.settingNode(TRAFFIC_ECONOMY_KEY), ctx.settingNode(TRAFFIC_ECONOMY_WHEN_KEY)],
      },
      {
        id: 'network',
        type: 'section',
        title: 'Ліміт дорогих мереж',
        footer: 'Дорогі мережі — хотспот і мобільний інтернет: це macOS каже воркеру MaControl. Один ліміт на день на всі такі мережі.',
        children: [
          ctx.settingNode(TRAFFIC_COSTLY_LIMIT_KEY),
          {
            id: 'network.costly.used',
            type: 'progress',
            label: 'Сьогодні',
            icon: { symbol: 'personalhotspot', tone: 'orange' },
            value: 0,
            max: 1,
            warnAt: TRAFFIC_WARN_AT,
            alertAt: TRAFFIC_ALERT_AT,
            tone: 'green',
            show: showWhen('traffic.live.costlyLimit', 'true'),
            data: trafficData('overview', 'limit'),
          },
        ],
      },
      {
        id: 'limits',
        type: 'section',
        title: 'Ліміти програм',
        actions: [
          {
            id: 'limits.add',
            label: 'Додати ліміт',
            icon: { symbol: 'plus', tone: 'accent' },
            variant: 'default',
            action: { module: TRAFFIC_MODULE, name: 'addLimit' },
            form: {
              title: 'Ліміт програми',
              submit: 'Додати',
              fields: [
                { name: 'app', label: 'Програма', kind: 'text', placeholder: 'Dropbox', required: true },
                { name: 'limit', label: 'На день', kind: 'number', min: 10, max: 100000, step: 10, unit: 'МБ', value: '500', required: true },
              ],
            },
          },
        ],
        footer: 'Назва — як у списку «Програми сьогодні». «Без ліміту» знімає ліміт.',
        children: limits.length ? limits.flatMap(limitRows) : [{ id: 'limits.empty', type: 'row', label: 'Лімітів немає' }],
      },
    ],
  };
}
