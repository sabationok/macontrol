import { defineProps, defineValueBind, type UiPage, type UiRow } from '@macontrol/contracts';
import { menuItem } from '../../modules/helpers/menu-item';
import { maskRouterMac, NETWORK_COST_OPTIONS, NETWORK_KIND_NONE, NETWORK_KIND_OPTIONS, type NetworkEntity, type NetworksService } from '../../networks';
import { MAC_ONLY_HINT } from '../../web-ui/constants/web-ui';
import { webUiAction } from '../../web-ui/helpers/web-ui-action';
import { TRAFFIC_MODULE, TRAFFIC_NETWORKS_PAGE, trafficNetworkPage } from '../constants/traffic';
import { networkInfoPath } from '../helpers/traffic-networks-live';

/**
 * Сторінка мережі (`traffic-network-<id>`): що це за мережа (назва, вид, «дорога»), доступ і як сервер її впізнає.
 * Розмітка одна для будь-якої мережі, значення — зі стейту (`live.traffic.network<id><поле>`): вид і вартість
 * міняються патчем стейту. Структуру міняють лише назва (заголовок, форма) і довіра (яка з кнопок). Довіра — за MAC роутера; дає і забирає її лише аппка на Mac
 * (дії `webUi.addNetwork` / `removeNetwork`, сервер перевіряє джерело).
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
        actions: [
          menuItem(`${id}-rename`, 'Перейменувати', { module: TRAFFIC_MODULE, name: 'renameNetwork', params }, {
            form: {
              title: 'Назва мережі',
              submit: 'Зберегти',
              fields: [{ name: 'name', label: 'Назва', kind: 'text', placeholder: network.ssids.at(-1) ?? 'Дім', value: network.name ?? '' }],
            },
          }),
        ],
        footer: 'Вартість за видом: дім і робота — низька, публічна — середня, хотспот — висока. Середня й висока йдуть під ліміт і економ-режим. Порожня назва — як Wi-Fi.',
        children: [
          {
            id: `${id}-name`,
            type: 'row',
            label: 'Назва',
            value: title,
            bind: defineProps<UiRow>({ value: networkInfoPath(network.id, 'Name'), hint: networkInfoPath(network.id, 'NameHint') }),
          },
          {
            id: `${id}-kind`,
            type: 'row',
            label: 'Вид',
            control: { type: 'select', value: network.kind ?? NETWORK_KIND_NONE, options: NETWORK_KIND_OPTIONS, action: { module: TRAFFIC_MODULE, name: 'setNetworkKind', params } },
            bind: defineValueBind(networkInfoPath(network.id, 'Kind')),
          },
          {
            id: `${id}-cost`,
            type: 'row',
            label: 'Вартість',
            control: { type: 'select', value: network.cost, options: NETWORK_COST_OPTIONS, action: { module: TRAFFIC_MODULE, name: 'setNetworkCost', params } },
            bind: defineProps<UiRow>({ value: networkInfoPath(network.id, 'Cost'), hint: networkInfoPath(network.id, 'CostHint') }),
          },
        ],
      },
      {
        id: `${id}-access`,
        type: 'section',
        title: 'Доступ',
        footer: 'Довіра — за роутером, не за назвою: Wi-Fi з такою самою назвою деінде довіреним не стане.',
        actions: [
          network.trustedAt
            ? menuItem(`${id}-untrust`, 'Не довіряти', webUiAction('removeNetwork', params), {
                variant: 'danger',
                scope: 'mac',
                hint: MAC_ONLY_HINT,
                confirm: { title: 'Не довіряти мережі?', text: 'У ній сервер відповідатиме лише цьому Mac.', ok: 'Не довіряти' },
              })
            : menuItem(`${id}-trust`, 'Довірити', webUiAction('addNetwork', params), { variant: 'accent', scope: 'mac', hint: MAC_ONLY_HINT }),
        ],
        children: [
          {
            id: `${id}-trusted`,
            type: 'row',
            label: 'Довірена',
            value: network.trustedAt ? 'так' : 'ні',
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
