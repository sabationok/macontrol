import type { UiOption, UiPage } from '@macontrol/contracts';
import { menuItem } from '../../modules/helpers/menu-item';
import { NETWORK_KIND_NONE, NETWORK_KIND_OPTIONS, type NetworkEntity, type NetworksService } from '../../networks';
import { TRAFFIC_MODULE, TRAFFIC_NETWORKS_PAGE, trafficNetworkPage } from '../constants/traffic';

/** MAC роутера на сторінці: середина схована, як у макеті (`a4:2b:b0:••:••:1c`) — сторінку видно і з вебу. */
function maskMac(mac: string): string {
  const parts = mac.split(':');
  return parts.length === 6 ? [...parts.slice(0, 3), '••', '••', parts[5]].join(':') : mac;
}

function day(iso: string): string {
  return new Date(iso).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' });
}

function yesNo(value: boolean | null): string {
  return value === null ? 'невідомо' : value ? 'так' : 'ні';
}

/** «Як каже macOS» / «Як для хотспота» — чим стане «Дорога», якщо власник нічого не вибрав. */
function costlyOptions(networks: NetworksService, network: NetworkEntity): UiOption[] {
  const auto = network.kind === 'hotspot' ? 'Як для хотспота (так)' : `Як каже macOS (${yesNo(networks.costlyOf({ ...network, costly: 'auto' }))})`;
  return [
    { value: 'auto', label: auto },
    { value: 'yes', label: 'Так' },
    { value: 'no', label: 'Ні' },
  ];
}

/**
 * Сторінка мережі (`traffic-network-<id>`): що це за мережа (назва, вид, «дорога»), доступ і як сервер її впізнає.
 * Значення — у структурі: змінює їх лише власник, і після зміни сторінка перебудовується (`NetworksService.changed$`).
 * «Довірена» поки за назвою Wi-Fi (`TrustedNetworksService`): тут лише стан, змінює її «Web UI → Мережі» на Mac.
 */
export function buildTrafficNetworkPage(networks: NetworksService, network: NetworkEntity, trusted: boolean): UiPage {
  const id = trafficNetworkPage(network.id);
  const params = { id: network.id };
  const title = networks.titleOf(network);
  const current = networks.current?.id === network.id;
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
        footer: 'Вид дає значення за замовчуванням: хотспот — дорога. Будь-що можна перевизначити тут. Порожня назва — як Wi-Fi.',
        children: [
          { id: `${id}-name`, type: 'row', label: 'Назва', value: network.name ?? title, ...(network.name ? {} : { hint: 'як Wi-Fi' }) },
          {
            id: `${id}-kind`,
            type: 'row',
            label: 'Вид',
            control: { type: 'select', value: network.kind ?? NETWORK_KIND_NONE, options: NETWORK_KIND_OPTIONS, action: { module: TRAFFIC_MODULE, name: 'setNetworkKind', params } },
          },
          {
            id: `${id}-costly`,
            type: 'row',
            label: 'Дорога',
            hint: 'Ліміт дорогих мереж і економ-режим',
            control: { type: 'select', value: network.costly, options: costlyOptions(networks, network), action: { module: TRAFFIC_MODULE, name: 'setNetworkCostly', params } },
          },
        ],
      },
      {
        id: `${id}-access`,
        type: 'section',
        title: 'Доступ',
        footer: 'Довірену мережу поки задає назва Wi-Fi: змінює її «Web UI → Мережі» в аппці на Mac.',
        children: [{ id: `${id}-trusted`, type: 'row', label: 'Довірена', value: trusted ? 'так' : 'ні', hint: 'Web UI відкривається з телефона й ноута' }],
      },
      {
        id: `${id}-identity`,
        type: 'section',
        title: 'Як я її впізнаю',
        children: [
          { id: `${id}-mac`, type: 'row', label: 'MAC роутера', value: maskMac(network.routerMac), hint: 'ключ мережі, не залежить від назви' },
          { id: `${id}-ssids`, type: 'row', label: 'Назви Wi-Fi', value: network.ssids.join(', ') || '—', hint: 'які бачив у цій мережі' },
          { id: `${id}-seen`, type: 'row', label: 'Вперше · востаннє', value: `${day(network.firstSeenAt)} · ${current ? 'зараз' : day(network.lastSeenAt)}` },
        ],
      },
    ],
  };
}
