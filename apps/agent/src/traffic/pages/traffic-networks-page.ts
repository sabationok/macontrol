import { defineProps } from '@macontrol/contracts';
import type { UiList, UiPage } from '@macontrol/contracts';
import { TRAFFIC_MODULE, TRAFFIC_NETWORKS_PAGE } from '../constants/traffic';

const L = 'live.traffic';

/**
 * «Трафік → Мережі»: де Mac зараз і всі мережі, де він був. Обидва списки — компонент `list`, рядки з
 * `live.traffic.networksCurrent` / `networksKnown` (`trafficNetworksLive`); рядок відкриває сторінку мережі.
 */
export function buildTrafficNetworksPage(): UiPage {
  return {
    id: TRAFFIC_NETWORKS_PAGE,
    module: TRAFFIC_MODULE,
    title: 'Мережі',
    icon: { symbol: 'wifi', tone: 'green' },
    group: 'modules',
    children: [
      {
        id: 'networks-now',
        type: 'section',
        title: 'Зараз',
        children: [
          { id: 'networks-current', type: 'list', items: [], empty: 'Mac зараз не в мережі', bind: defineProps<UiList>({ items: `${L}.networksCurrent` }) },
        ],
      },
      {
        id: 'networks-known',
        type: 'section',
        title: 'Відомі мережі',
        footer: 'Кожна мережа, де був Mac, зʼявляється тут сама. Одна мережа — один рядок, навіть якщо в неї кілька назв Wi-Fi чи точок доступу. Дві різні мережі з однаковою назвою — два рядки.',
        children: [
          { id: 'networks-list', type: 'list', items: [], empty: 'Інших мереж ще не було', bind: defineProps<UiList>({ items: `${L}.networksKnown` }) },
        ],
      },
    ],
  };
}
