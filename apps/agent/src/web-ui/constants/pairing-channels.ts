import { CONNECTION_TYPE_DICT, ENTRY_POINT_DICT, type DevicePairingMode, type UiIcon } from '@macontrol/contracts';
import { TAILSCALE_LABEL, WEBHOOXY_LABEL } from '../../connections';

/** Канал сполучення: як він зветься у фільтрі, його провайдер і як з нього заходять. */
export interface PairingChannel {
  mode: DevicePairingMode;
  tab: string;
  provider: string;
  icon: UiIcon;
  hint: string;
}

export const PAIRING_CHANNELS: PairingChannel[] = [
  { mode: 'local', tab: ENTRY_POINT_DICT.lan.label, provider: 'Wi-Fi', icon: { symbol: 'wifi', tone: 'accent' }, hint: 'Відкрий на телефоні або ноуті в тій самій Wi-Fi: відскануй QR або сполучи кодом.' },
  {
    mode: 'tailnet',
    tab: CONNECTION_TYPE_DICT['private-network'].label,
    provider: TAILSCALE_LABEL,
    icon: { symbol: 'point.3.connected.trianglepath.dotted', tone: 'accent' },
    hint: 'Відкрий з будь-якої мережі на своєму пристрої з Tailscale.',
  },
  {
    mode: 'remote',
    tab: CONNECTION_TYPE_DICT.proxy.label,
    provider: WEBHOOXY_LABEL,
    icon: { symbol: 'antenna.radiowaves.left.and.right', tone: 'indigo' },
    hint: 'Відкрий з будь-якої мережі: вхід іде через Web UI на Vercel.',
  },
];

/** Чому в каналу зараз немає посилання — словом для статусу і реченням для коментаря. */
export const PAIRING_UNAVAILABLE: Record<string, { status: string; text: string }> = {
  noNetwork: { status: 'Недоступно', text: 'Mac не в мережі: немає адреси, за якою пристрій міг би його знайти.' },
  tailnetOff: { status: 'Вимкнено', text: 'Tailscale не запущений на Mac або вимкнений: увімкни модуль Tailscale.' },
  disabled: { status: 'Вимкнено', text: 'Webhooxy вимкнено на сервері.' },
  relayOff: { status: 'Не підключено', text: 'Webhooxy не підключений: увімкни його в Агент → Огляд → Віддалений доступ.' },
};

/** Причина без опису: посилання просто немає. */
export const PAIRING_UNAVAILABLE_FALLBACK = { status: 'Недоступно', text: 'Посилання зараз недоступне.' };
