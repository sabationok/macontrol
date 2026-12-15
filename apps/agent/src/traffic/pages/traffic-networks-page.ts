import type { UiPage } from '@macontrol/contracts';
import { TRAFFIC_MODULE, TRAFFIC_NETWORKS_PAGE } from '../constants/traffic';
import { trafficData } from '../helpers/traffic-data';

/**
 * «Трафік → Мережі»: де Mac зараз і всі мережі, де він був. Обидва списки — компонент `list`, рядки з
 * джерела `traffic.networks` (частини `current` і `known`); рядок відкриває сторінку мережі.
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
        id: 'now',
        type: 'section',
        title: 'Зараз',
        children: [
          { id: 'now.current', type: 'list', items: [], empty: 'Mac зараз не в мережі', data: trafficData('networks', 'current') },
        ],
      },
      {
        id: 'known',
        type: 'section',
        title: 'Відомі мережі',
        footer: 'Кожна мережа, де був Mac, зʼявляється тут сама. Одна мережа — один рядок, навіть якщо в неї кілька назв Wi-Fi чи точок доступу. Дві різні мережі з однаковою назвою — два рядки.',
        children: [
          { id: 'known.list', type: 'list', items: [], empty: 'Інших мереж ще не було', data: trafficData('networks', 'known') },
        ],
      },
    ],
  };
}
