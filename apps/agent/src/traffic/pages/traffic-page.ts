import { defineProps, showUnless, showWhen } from '@macontrol/contracts';
import type { UiList, UiNotice, UiPage, UiProgress, UiRow } from '@macontrol/contracts';
import type { ModuleContext } from '../../modules/types/mac-module';
import { TRAFFIC_ALERT_AT, TRAFFIC_MODULE, TRAFFIC_PAGE, TRAFFIC_WARN_AT } from '../constants/traffic';
import { TRAFFIC_APPS_COUNT_KEY, TRAFFIC_APPS_MIN_KEY } from '../constants/traffic-settings';
import type { TrafficService } from '../services/traffic.service';

const L = 'live.traffic';

/**
 * «Трафік → Огляд»: мережа зараз, ліміт дорогої мережі, підсумок дня з порівнянням з учора, графік по годинах і
 * програми. Лише структура: значення — з `live.traffic.*` (`trafficLive`), точки графіка — зі статистики.
 */
export function buildTrafficPage(ctx: ModuleContext, traffic: TrafficService): UiPage {
  return {
    id: TRAFFIC_PAGE,
    module: TRAFFIC_MODULE,
    title: 'Огляд',
    icon: { symbol: 'arrow.up.arrow.down', tone: 'green' },
    group: 'modules',
    children: [
      {
        id: 'counter-off',
        type: 'notice',
        variant: 'info',
        icon: { symbol: 'hourglass', tone: 'gray' },
        title: 'Лічильник програм ще не підключено',
        text: 'Байти програм рахуватиме воркер MaControl. Поки він їх не шле, підсумки й графік порожні.',
        show: showWhen(`${L}.counter`, 'off'),
      },
      {
        id: 'network',
        type: 'notice',
        variant: 'info',
        icon: { symbol: 'wifi', tone: 'orange' },
        title: '',
        text: '',
        bind: defineProps<UiNotice>({ title: `${L}.networkTitle`, text: `${L}.networkText`, variant: `${L}.networkVariant` }),
      },
      {
        id: 'network-limit',
        type: 'section',
        title: 'Ліміт дорогих мереж',
        show: showWhen(`${L}.costlyLimit`, 'on'),
        children: [
          {
            id: 'costly-used',
            type: 'progress',
            label: 'Сьогодні',
            icon: { symbol: 'personalhotspot', tone: 'orange' },
            value: 0,
            max: 1,
            hint: 'На 80% — попередження, на 100% — ліміт вичерпано',
            tone: 'green',
            warnAt: TRAFFIC_WARN_AT,
            alertAt: TRAFFIC_ALERT_AT,
            bind: defineProps<UiProgress>({ value: `${L}.costlyUsed`, max: `${L}.costlyMax`, valueLabel: `${L}.costlyLabel` }),
          },
        ],
      },
      {
        id: 'totals',
        type: 'section',
        kind: 'summary',
        title: 'Сьогодні',
        children: [
          { id: 'total-in', type: 'row', label: 'Прийнято', bind: defineProps<UiRow>({ value: `${L}.inValue`, unit: `${L}.inUnit`, compare: `${L}.inCompare` }) },
          { id: 'total-out', type: 'row', label: 'Віддано', bind: defineProps<UiRow>({ value: `${L}.outValue`, unit: `${L}.outUnit`, compare: `${L}.outCompare` }) },
          { id: 'total-costly', type: 'row', label: 'Дорогі мережі', bind: defineProps<UiRow>({ value: `${L}.costlyValue`, unit: `${L}.costlyUnit`, compare: `${L}.costlyCompare` }) },
        ],
      },
      ctx.liveChart({
        id: 'chart',
        title: 'По годинах',
        format: 'bytes',
        period: 'today',
        tones: { Прийнято: 'green', Віддано: 'accent' },
        points: (window) => traffic.points(window),
      }),
      {
        id: 'apps',
        type: 'section',
        title: 'Програми сьогодні',
        children: [
          ctx.settingNode(TRAFFIC_APPS_COUNT_KEY),
          ctx.settingNode(TRAFFIC_APPS_MIN_KEY),
          {
            id: 'apps-list',
            type: 'list',
            empty: 'Ще нічого не пораховано',
            items: [],
            sorts: [
              { id: 'total', label: 'Обсяг', by: 'data.total', order: 'desc' },
              { id: 'name', label: 'Назва', by: 'label', order: 'asc' },
              { id: 'in', label: '↓', by: 'data.in', order: 'desc' },
              { id: 'out', label: '↑', by: 'data.out', order: 'desc' },
            ],
            bind: defineProps<UiList>({ items: `${L}.apps` }),
          },
          { id: 'apps-more', type: 'row', label: '', show: showUnless(`${L}.appsMore`, 'null'), bind: defineProps<UiRow>({ label: `${L}.appsMore` }) },
        ],
      },
    ],
  };
}
