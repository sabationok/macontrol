import type { LiveValue, UiList } from '@macontrol/contracts';
import { NETWORK_KIND_LABEL, NETWORK_KIND_NONE, type NetworkEntity, type NetworksService } from '../../networks';
import { trafficNetworkPage } from '../constants/traffic';

type ListItem = UiList['items'][number];

const DAY_MS = 86_400_000;

/** «зараз тут», «сьогодні», «вчора», «5 днів тому»: коли Mac був у мережі востаннє. */
export function networkSeenLabel(network: NetworkEntity, current: boolean, now: Date): string {
  if (current) return 'зараз тут';
  const seen = new Date(network.lastSeenAt);
  const days = Math.floor((startOfDay(now) - startOfDay(seen)) / DAY_MS);
  if (days <= 0) return 'сьогодні';
  if (days === 1) return 'вчора';
  if (days < 7) return `${days} дн. тому`;
  if (days < 30) return `${Math.floor(days / 7)} тиж. тому`;
  return `${Math.floor(days / 30)} міс. тому`;
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Рядок мережі для списку: назва, Wi-Fi і коли востаннє; вид — міткою; «дорога» — значенням праворуч. */
function networkItem(networks: NetworksService, network: NetworkEntity, now: Date): ListItem {
  const current = networks.current?.id === network.id;
  const wifi = network.name ? network.ssids.join(', ') : '';
  const costly = networks.costlyOf(network);
  return {
    id: `net-${network.id}`,
    label: networks.titleOf(network),
    hint: [wifi, networkSeenLabel(network, current, now)].filter(Boolean).join(' · '),
    chip: network.kind ? NETWORK_KIND_LABEL[network.kind].toLowerCase() : 'не позначена',
    ...(costly === true ? { value: 'дорога', tone: 'orange' as const } : current ? { tone: 'green' as const } : {}),
    open: trafficNetworkPage(network.id),
  };
}

/**
 * Що сторінка мережі бере зі стейту: назва, довіра, вибрані вид і «дорога». Ключі пласкі (`network7Name`), як і решта
 * `live.<модуль>`.
 */
type NetworkInfoField = 'Name' | 'Trusted' | 'Kind' | 'Costly';

function networkInfoKey(id: number, field: NetworkInfoField): string {
  return `network${id}${field}`;
}

function networkInfo(networks: NetworksService, network: NetworkEntity): Record<string, LiveValue> {
  return {
    [networkInfoKey(network.id, 'Name')]: networks.titleOf(network),
    [networkInfoKey(network.id, 'Trusted')]: network.trustedAt ? 'так' : 'ні',
    [networkInfoKey(network.id, 'Kind')]: network.kind ?? NETWORK_KIND_NONE,
    [networkInfoKey(network.id, 'Costly')]: network.costly,
  };
}

/** Шлях значення мережі в AppState для `bind` сторінки мережі. */
export function networkInfoPath(id: number, field: NetworkInfoField): `live.traffic.${string}` {
  return `live.traffic.${networkInfoKey(id, field)}`;
}

/**
 * Живі значення сторінки «Мережі»: мережа зараз і відомі мережі — рядки компонента `list`, сторінка лише каже, куди
 * їх покласти. `network<id>Name` / `Trusted` — для сторінок мереж. Без MAC роутера (воркер до 0.10.0 чи мережі немає) «Зараз» показує назву Wi-Fi без переходу.
 */
export function trafficNetworksLive(networks: NetworksService, now = new Date()): Record<string, LiveValue> {
  const current = networks.current;
  const all = networks.list();
  const fallback: ListItem[] = networks.ssid
    ? [{ id: 'net-unknown', label: networks.ssid, hint: 'адресу роутера воркер ще не сказав', chip: 'невідома' }]
    : [];
  return {
    networksCurrent: current ? [networkItem(networks, current, now)] : fallback,
    networksKnown: all.filter((network) => network.id !== current?.id).map((network) => networkItem(networks, network, now)),
    ...Object.assign({}, ...all.map((network) => networkInfo(networks, network))),
  };
}
