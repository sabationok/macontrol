import { defineProps, defineValueBind, type UiOption, type UiPage, type UiRow } from '@macontrol/contracts';
import { menuItem } from '../../modules/helpers/menu-item';
import { maskRouterMac, NETWORK_KIND_NONE, NETWORK_KIND_OPTIONS, type NetworkEntity, type NetworksService } from '../../networks';
import { MAC_ONLY_HINT } from '../../web-ui/constants/web-ui';
import { webUiAction } from '../../web-ui/helpers/web-ui-action';
import { TRAFFIC_MODULE, TRAFFIC_NETWORKS_PAGE, trafficNetworkPage } from '../constants/traffic';
import { networkInfoPath } from '../helpers/traffic-networks-live';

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
 * Назва і довіра — зі стейту (`live.traffic.network<id>Name` / `Trusted`), решта — у структурі: після зміни сторінка
 * перебудовується (`NetworksService.changed$`). Довіра — за MAC роутера; дає і забирає її лише аппка на Mac
 * (дії `webUi.addNetwork` / `removeNetwork`, сервер перевіряє джерело).
 */
export function buildTrafficNetworkPage(networks: NetworksService, network: NetworkEntity): UiPage {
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
          {
            id: `${id}-name`,
            type: 'row',
            label: 'Назва',
            value: title,
            ...(network.name ? {} : { hint: 'як Wi-Fi' }),
            bind: defineProps<UiRow>({ value: networkInfoPath(network.id, 'Name') }),
          },
          {
            id: `${id}-kind`,
            type: 'row',
            label: 'Вид',
            control: { type: 'select', value: network.kind ?? NETWORK_KIND_NONE, options: NETWORK_KIND_OPTIONS, action: { module: TRAFFIC_MODULE, name: 'setNetworkKind', params } },
            bind: defineValueBind(networkInfoPath(network.id, 'Kind')),
          },
          {
            id: `${id}-costly`,
            type: 'row',
            label: 'Дорога',
            hint: 'Ліміт дорогих мереж і економ-режим',
            control: { type: 'select', value: network.costly, options: costlyOptions(networks, network), action: { module: TRAFFIC_MODULE, name: 'setNetworkCostly', params } },
            bind: defineValueBind(networkInfoPath(network.id, 'Costly')),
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
          { id: `${id}-ssids`, type: 'row', label: 'Назви Wi-Fi', value: network.ssids.join(', ') || '—', hint: 'які бачив у цій мережі' },
          { id: `${id}-seen`, type: 'row', label: 'Вперше · востаннє', value: `${day(network.firstSeenAt)} · ${current ? 'зараз' : day(network.lastSeenAt)}` },
        ],
      },
    ],
  };
}
