import { defineProps, defineValueBind, type UiPage, type UiRow } from '@macontrol/contracts';
import { maskRouterMac, NETWORK_COST_AUTO, NETWORK_COST_OPTIONS, NETWORK_KIND_NONE, NETWORK_KIND_OPTIONS, type NetworkEntity, type NetworksService } from '../../networks';
import { TRAFFIC_MODULE, TRAFFIC_NETWORKS_PAGE, trafficNetworkPage } from '../constants/traffic';
import { NETWORK_DICT, networkDictId } from '../helpers/traffic-network-dicts';
import { networkInfoPath } from '../helpers/traffic-networks-live';

/**
 * Сторінка мережі (`traffic-network-<id>`): що це за мережа (назва, вид, вартість), доступ і як сервер її впізнає.
 * Шаблон один для будь-якої мережі й від даних не залежить: значення — зі стейту (`live.traffic.network<id><поле>`),
 * варіанти селектів і дії — з довідників (`dicts`, `traffic-network-dicts`), яку з дій довіри показати — список ID у
 * стейті. Назва в індексі роутів (меню, крихти) — єдине, що міняє перейменування. Довіра — за MAC роутера; дає і
 * забирає її лише аппка на Mac (дії `webUi.addNetwork` / `removeNetwork`, сервер перевіряє джерело).
 */
export function buildTrafficNetworkPage(networks: NetworksService, network: NetworkEntity): UiPage {
  const id = trafficNetworkPage(network.id);
  const params = { id: network.id };
  const title = networks.titleOf(network);
  return {
    id,
    module: TRAFFIC_MODULE,
    title,
    icon: { symbol: 'wifi', tone: 'green' },
    group: 'modules',
    parent: TRAFFIC_NETWORKS_PAGE,
    detail: true,
    children: [
      {
        id: `${id}-what`,
        type: 'section',
        title: 'Що це за мережа',
        actions: [],
        dict: { actions: networkDictId(NETWORK_DICT.name), params },
        footer: 'Вартість за видом: дім і робота — низька, публічна — середня, хотспот — висока. Середня й висока йдуть під ліміт і економ-режим. Порожня назва — як Wi-Fi.',
        children: [
          {
            id: `${id}-name`,
            type: 'row',
            label: 'Назва',
            value: '—',
            bind: defineProps<UiRow>({ value: networkInfoPath(network.id, 'Name'), hint: networkInfoPath(network.id, 'NameHint') }),
          },
          {
            id: `${id}-kind`,
            type: 'row',
            label: 'Вид',
            control: { type: 'select', value: NETWORK_KIND_NONE, options: NETWORK_KIND_OPTIONS, action: { module: TRAFFIC_MODULE, name: 'setNetworkKind', params } },
            dict: { options: networkDictId(NETWORK_DICT.kind) },
            bind: defineValueBind(networkInfoPath(network.id, 'Kind')),
          },
          {
            id: `${id}-cost`,
            type: 'row',
            label: 'Вартість',
            control: { type: 'select', value: NETWORK_COST_AUTO, options: NETWORK_COST_OPTIONS, action: { module: TRAFFIC_MODULE, name: 'setNetworkCost', params } },
            dict: { options: networkDictId(NETWORK_DICT.cost) },
            bind: defineProps<UiRow>({ value: networkInfoPath(network.id, 'Cost'), hint: networkInfoPath(network.id, 'CostHint') }),
          },
        ],
      },
      {
        id: `${id}-access`,
        type: 'section',
        title: 'Доступ',
        footer: 'Довіра — за роутером, не за назвою: Wi-Fi з такою самою назвою деінде довіреним не стане.',
        actions: [],
        dict: { actions: networkDictId(NETWORK_DICT.trust), available: networkInfoPath(network.id, 'Trust'), params },
        children: [
          {
            id: `${id}-trusted`,
            type: 'row',
            label: 'Довірена',
            value: '—',
            hint: 'Web UI відкривається з телефона й ноута',
            bind: defineProps<UiRow>({ value: networkInfoPath(network.id, 'Trusted') }),
          },
        ],
      },
      {
        id: `${id}-identity`,
        type: 'section',
        title: 'Як я її впізнаю',
        children: [
          { id: `${id}-mac`, type: 'row', label: 'MAC роутера', value: maskRouterMac(network.routerMac), hint: 'ключ мережі, не залежить від назви' },
          { id: `${id}-ssids`, type: 'row', label: 'Назви Wi-Fi', value: '—', hint: 'які бачив у цій мережі', bind: defineProps<UiRow>({ value: networkInfoPath(network.id, 'Ssids') }) },
          { id: `${id}-seen`, type: 'row', label: 'Вперше · востаннє', value: '—', bind: defineProps<UiRow>({ value: networkInfoPath(network.id, 'Seen') }) },
        ],
      },
    ],
  };
}
