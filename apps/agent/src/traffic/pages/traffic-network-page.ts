import { defineProps, defineValueBind, type UiPage, type UiRow } from '@macontrol/contracts';
import { maskRouterMac, NETWORK_COST_AUTO, NETWORK_COST_OPTIONS, NETWORK_KIND_NONE, NETWORK_KIND_OPTIONS } from '../constants/networks';
import type { NetworkEntity } from '../entities/network.entity';
import type { NetworksService } from '../services/networks.service';
import { TRAFFIC_MODULE, TRAFFIC_NETWORKS_PAGE, trafficNetworkPage } from '../constants/traffic';
import { NETWORK_DICT, networkDictId } from '../helpers/traffic-network-dicts';
import { networkInfoPath } from '../helpers/traffic-networks-view';

/**
 * Сторінка мережі (`traffic-network-<id>`): що це за мережа (назва, вид, вартість) і як сервер її впізнає.
 * Шаблон один для будь-якої мережі й від даних не залежить: значення — зі стейту (`traffic.view.networks.<id>.<поле>`),
 * дія перейменування — з довідника `traffic.actions`. Назва в індексі роутів (меню, крихти) — єдине, що міняє перейменування.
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
        id: 'what',
        type: 'section',
        title: 'Що це за мережа',
        actions: [],
        dict: { actions: networkDictId(NETWORK_DICT.name), params },
        footer: 'Вартість за видом: дім і робота — низька, публічна — середня, хотспот — висока. Середня й висока йдуть під ліміт і економ-режим. Порожня назва — як Wi-Fi.',
        children: [
          {
            id: 'name',
            type: 'row',
            label: 'Назва',
            value: '—',
            bind: defineProps<UiRow>({ value: networkInfoPath(network.id, 'name'), hint: networkInfoPath(network.id, 'nameHint') }),
          },
          {
            id: 'kind',
            type: 'row',
            label: 'Вид',
            control: { type: 'select', value: NETWORK_KIND_NONE, options: NETWORK_KIND_OPTIONS, action: { module: TRAFFIC_MODULE, name: 'setNetworkKind', params } },
            bind: defineValueBind(networkInfoPath(network.id, 'kind')),
          },
          {
            id: 'cost',
            type: 'row',
            label: 'Вартість',
            control: { type: 'select', value: NETWORK_COST_AUTO, options: NETWORK_COST_OPTIONS, action: { module: TRAFFIC_MODULE, name: 'setNetworkCost', params } },
            bind: defineProps<UiRow>({ value: networkInfoPath(network.id, 'cost'), hint: networkInfoPath(network.id, 'costHint') }),
          },
        ],
      },
      {
        id: 'identity',
        type: 'section',
        title: 'Як я її впізнаю',
        children: [
          { id: 'mac', type: 'row', label: 'MAC роутера', value: maskRouterMac(network.routerMac), hint: 'ключ мережі, не залежить від назви' },
          { id: 'ssids', type: 'row', label: 'Назви Wi-Fi', value: '—', hint: 'які бачив у цій мережі', bind: defineProps<UiRow>({ value: networkInfoPath(network.id, 'ssids') }) },
          { id: 'seen', type: 'row', label: 'Вперше · востаннє', value: '—', bind: defineProps<UiRow>({ value: networkInfoPath(network.id, 'seen') }) },
        ],
      },
    ],
  };
}
