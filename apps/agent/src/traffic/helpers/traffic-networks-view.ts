import type { TrafficNetworkView, TrafficState, UiList } from '@macontrol/contracts';
import { isPaidCost, NETWORK_COST_LABEL, NETWORK_KIND_LABEL, NETWORK_KIND_NONE } from '../constants/networks';
import type { NetworkEntity } from '../entities/network.entity';
import type { NetworksService } from '../services/networks.service';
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

/** Рядок мережі для списку: назва, Wi-Fi і коли востаннє; вид — міткою; платна вартість — значенням праворуч. */
function networkItem(networks: NetworksService, network: NetworkEntity, now: Date): ListItem {
  const current = networks.current?.id === network.id;
  const wifi = network.name ? network.ssids.join(', ') : '';
  const cost = networks.costOf(network);
  return {
    id: `net-${network.id}`,
    label: networks.titleOf(network),
    hint: [wifi, networkSeenLabel(network, current, now)].filter(Boolean).join(' · '),
    chip: network.kind ? NETWORK_KIND_LABEL[network.kind].toLowerCase() : 'не позначена',
    ...(cost && isPaidCost(cost) ? { value: NETWORK_COST_LABEL[cost].toLowerCase(), tone: 'orange' as const } : current ? { tone: 'green' as const } : {}),
    open: trafficNetworkPage(network.id),
  };
}

function day(iso: string): string {
  return new Date(iso).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' });
}

/** Під вартістю: що дав би вид і що думає macOS (лише про мережу, де Mac зараз) — підказка, не значення. */
function costHint(networks: NetworksService, network: NetworkEntity, current: boolean): string {
  const byKind = networks.kindCostOf(network);
  const parts = [`за видом — ${byKind ? NETWORK_COST_LABEL[byKind].toLowerCase() : 'не вказана'}`];
  if (current && networks.osCostly !== null) parts.push(`macOS: ${networks.osCostly ? 'дорога' : 'не дорога'}`);
  return parts.join(' · ');
}

function networkInfo(networks: NetworksService, network: NetworkEntity): TrafficNetworkView {
  const current = networks.current?.id === network.id;
  return {
    name: networks.titleOf(network),
    nameHint: network.name ? '' : 'як Wi-Fi',
    own: network.name ?? '',
    kind: network.kind ?? NETWORK_KIND_NONE,
    cost: network.cost,
    costHint: costHint(networks, network, current),
    ssids: network.ssids.join(', ') || '—',
    seen: `${day(network.firstSeenAt)} · ${current ? 'зараз' : day(network.lastSeenAt)}`,
  };
}

/** Шлях значення мережі в AppState для `bind` сторінки мережі: `traffic.view.networks.<id>.<поле>`. */
export function networkInfoPath<F extends keyof TrafficNetworkView & string>(id: number, field: F): `traffic.view.networks.${number}.${F}` {
  return `traffic.view.networks.${id}.${field}`;
}

/**
 * `traffic.view.networks`: значення сторінок мереж за id (рядки; їх міняє форма сторінки мережі, тож вони в стейті).
 * Списки «Зараз» і «Відомі» — не стейт, а джерело `traffic.networks` (`trafficNetworkLists`).
 */
export function trafficNetworksView(networks: NetworksService): Pick<TrafficState['view'], 'networks'> {
  return { networks: Object.fromEntries(networks.list().map((network) => [network.id, networkInfo(networks, network)])) };
}

/**
 * `traffic.networks`: мережа зараз і відомі мережі — рядки компонента `list`. Без MAC роутера (воркер до 0.10.0 чи
 * мережі немає) «Зараз» показує назву Wi-Fi без переходу.
 */
export function trafficNetworkLists(networks: NetworksService, now = new Date()): Record<'current' | 'known', () => unknown> {
  const current = networks.current;
  const fallback: ListItem[] = networks.ssid
    ? [{ id: 'net-unknown', label: networks.ssid, hint: 'адресу роутера воркер ще не сказав', chip: 'невідома' }]
    : [];
  return {
    current: () => ({ items: current ? [networkItem(networks, current, now)] : fallback }),
    known: () => ({ items: networks.list().filter((network) => network.id !== current?.id).map((network) => networkItem(networks, network, now)) }),
  };
}
