import type { DevicePairingMode, UiIcon } from '@macontrol/contracts';

/** Канал сполучення: як він зветься у фільтрі, його провайдер і як з нього заходять. */
export interface PairingChannel {
  mode: DevicePairingMode;
  tab: string;
  provider: string;
  icon: UiIcon;
  hint: string;
}

export const PAIRING_CHANNELS: PairingChannel[] = [
  { mode: 'local', tab: 'Local', provider: 'Довірена Wi-Fi', icon: { symbol: 'wifi', tone: 'accent' }, hint: 'Відкрий на телефоні або ноуті в тій самій Wi-Fi.' },
  {
    mode: 'tailnet',
    tab: 'Private Networks',
    provider: 'Tailscale',
    icon: { symbol: 'point.3.connected.trianglepath.dotted', tone: 'accent' },
    hint: 'Відкрий з будь-якої мережі на своєму пристрої з Tailscale.',
  },
  {
    mode: 'remote',
    tab: 'Proxy',
    provider: 'Webhooxy',
    icon: { symbol: 'antenna.radiowaves.left.and.right', tone: 'indigo' },
    hint: 'Відкрий з будь-якої мережі: вхід іде через Web UI на Vercel.',
  },
];

/** Чому в каналу зараз немає посилання — словом для статусу і реченням для коментаря. */
export const PAIRING_UNAVAILABLE: Record<string, { status: string; text: string }> = {
  untrusted: { status: 'Недоступно', text: 'Mac не в довіреній Wi-Fi. Додай мережу на сторінці «Мережі» або обери Private Networks.' },
  noNetwork: { status: 'Недоступно', text: 'Mac не в мережі: немає адреси, за якою пристрій міг би його знайти.' },
  tailnetOff: { status: 'Вимкнено', text: 'Tailscale не запущений на Mac або вимкнений: увімкни модуль Tailscale.' },
  disabled: { status: 'Вимкнено', text: 'Webhooxy вимкнено на сервері.' },
  relayOff: { status: 'Не підключено', text: 'Webhooxy не підключений: увімкни його в Агент → Огляд → Віддалений доступ.' },
};

/** Причина без опису: посилання просто немає. */
export const PAIRING_UNAVAILABLE_FALLBACK = { status: 'Недоступно', text: 'Посилання зараз недоступне.' };
