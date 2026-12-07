import { defineProps, showWhen } from '@macontrol/contracts';
import type { UiList, UiNotice, UiPage, UiProgress, UiRow } from '@macontrol/contracts';
import type { ModuleContext } from '../../modules/types/mac-module';
import { TRAFFIC_ALERT_AT, TRAFFIC_MODULE, TRAFFIC_PAGE, TRAFFIC_WARN_AT } from '../constants/traffic';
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
          { id: 'total-in', type: 'row', label: 'Прийнято', bind: defineProps<UiRow>({ value: `${L}.inValue`, compare: `${L}.inCompare` }) },
          { id: 'total-out', type: 'row', label: 'Віддано', bind: defineProps<UiRow>({ value: `${L}.outValue`, compare: `${L}.outCompare` }) },
          { id: 'total-costly', type: 'row', label: 'Через дорогі мережі', bind: defineProps<UiRow>({ value: `${L}.costlyValue`, compare: `${L}.costlyCompare` }) },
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
        children: [{ id: 'apps-list', type: 'list', empty: 'Ще нічого не пораховано', items: [], bind: defineProps<UiList>({ items: `${L}.apps` }) }],
      },
    ],
  };
}
