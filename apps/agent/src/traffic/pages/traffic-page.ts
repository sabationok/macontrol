import { defineProps, showWhen } from '@macontrol/contracts';
import type { UiNotice, UiPage } from '@macontrol/contracts';
import type { ModuleContext } from '../../modules/types/module-manifest';
import { TRAFFIC_ALERT_AT, TRAFFIC_MODULE, TRAFFIC_PAGE, TRAFFIC_WARN_AT } from '../constants/traffic';
import { TRAFFIC_APPS_COUNT_KEY, TRAFFIC_APPS_MIN_KEY } from '../constants/traffic-settings';
import { trafficData } from '../helpers/traffic-data';
import type { TrafficService } from '../services/traffic.service';

/**
 * «Трафік → Огляд»: мережа зараз, ліміт дорогої мережі, підсумок дня з порівнянням з учора, графік по годинах і
 * програми. Лише структура: мережа — зі стейту (`traffic.view.network`), цифри й списки — з джерела `traffic.overview` (не стейт), прапорці — з `traffic.live.*`, точки графіка — зі статистики.
 */
export function buildTrafficPage(ctx: ModuleContext, traffic: TrafficService): UiPage {
  return {
    id: TRAFFIC_PAGE,
    module: TRAFFIC_MODULE,
    title: 'Трафік',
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
        show: showWhen('traffic.live.counting', 'false'),
      },
      {
        id: 'network',
        type: 'notice',
        variant: 'info',
        icon: { symbol: 'wifi', tone: 'orange' },
        title: '',
        text: '',
        bind: defineProps<UiNotice>({ title: 'traffic.view.network.title', text: 'traffic.view.network.text', variant: 'traffic.view.network.variant' }),
      },
      {
        id: 'network-limit',
        type: 'section',
        title: 'Ліміт дорогих мереж',
        show: showWhen('traffic.live.costlyLimit', 'true'),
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
            data: trafficData('overview', 'limit'),
          },
        ],
      },
      {
        id: 'totals',
        type: 'section',
        kind: 'summary',
        title: 'Сьогодні',
        children: [
          { id: 'totals.in', type: 'row', label: 'Прийнято', data: trafficData('overview', 'in') },
          { id: 'totals.out', type: 'row', label: 'Віддано', data: trafficData('overview', 'out') },
          { id: 'totals.costly', type: 'row', label: 'Дорогі мережі', data: trafficData('overview', 'costly') },
        ],
      },
      ctx.liveChart({
        id: 'chart',
        title: 'По годинах',
        format: 'bytes',
        period: 'today',
        tones: { Прийнято: 'green', Віддано: 'accent' },
        mirror: { below: ['Віддано'] },
        points: (window) => traffic.points(window),
      }),
      {
        id: 'apps',
        type: 'section',
        title: 'Програми сьогодні',
        // Фільтр окремим блоком над списком: що показано і скільки сховано видно одразу, а не під довгим списком.
        children: [
          ctx.settingNode(TRAFFIC_APPS_COUNT_KEY),
          ctx.settingNode(TRAFFIC_APPS_MIN_KEY),
          { id: 'apps.more', type: 'row', label: '', data: trafficData('overview', 'apps.more') },
        ],
      },
      {
        id: 'apps.items',
        type: 'section',
        children: [
          {
            id: 'apps.list',
            type: 'list',
            empty: 'Ще нічого не пораховано',
            items: [],
            sorting: {
              fields: [
                { label: 'Обсяг', by: 'data.total', order: 'desc' },
                { label: 'Назва', by: 'label', order: 'asc' },
                { label: 'Прийнято', by: 'data.in', order: 'desc' },
                { label: 'Віддано', by: 'data.out', order: 'desc' },
              ],
            },
            data: trafficData('overview', 'apps.list'),
          },
        ],
      },
    ],
  };
}
