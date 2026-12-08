import type { WebStoreState } from '../../web-store';
import type { SecretSource } from '@macontrol/contracts';
import type { ServerWebInfo } from '@macontrol/contracts';

/** Адреса, за якою відкривається Web UI; `url: null` — зараз недоступна, `note` каже чому. */
export interface WebUiAddress {
  id: string;
  label: string;
  symbol: string;
  url: string | null;
  note: string;
}

/** Жива вебсесія для сторінки «Вхід». */
export interface WebUiSessionRow {
  id: string;
  deviceName: string;
  /** Канал, через який сполучено пристрій сесії: `local` | `tailnet` | `remote`. */
  via: string;
  lastActiveAt: string;
  expiresAt: string;
}

/** Сполучений пристрій для сторінки «Пристрої». */
export interface WebUiDeviceRow {
  id: number;
  name: string;
  via: string;
  createdAt: string;
  lastSeenAt: string | null;
}

/** Усе, з чого будуються сторінки модуля «Web UI». Збирає WebUiMacModule, сторінки лише малюють. */
/** Remote KV Store: чи задано ключі і звідки сервер їх узяв (значення ніколи не йдуть у дерево). */
export interface WebUiRemoteStore {
  configured: boolean;
  source: SecretSource;
}

export interface WebUiSnapshot {
  addresses: WebUiAddress[];
  web: ServerWebInfo;
  passwordSet: boolean;
  sessions: WebUiSessionRow[];
  /** Звідки сервер узяв пароль Web UI; з env / Envify форма його не перебиває. */
  passwordSource: SecretSource;
  /** Ключ JWT аппки (квитки входу у Web UI через relay): задано і звідки. */
  jwtKey: { configured: boolean; source: SecretSource };
  networks: WebUiNetworks;
  remoteStore: WebUiRemoteStore;
  /** Сховище Web UI на Vercel: префікс сервера і стан підключення. */
  webStore: WebStoreState;
  devices: WebUiDeviceRow[];
  pendingRequests: number;
}

/** Мережа з реєстру (за MAC роутера) для сторінки «Мережі». */
export interface WebUiNetworkRow {
  id: number;
  title: string;
  trusted: boolean;
}

export interface WebUiNetworks {
  /** Де Mac зараз; null — роутера воркер ще не сказав (довірити нічого). */
  current: WebUiNetworkRow | null;
  /** Назва Wi-Fi зараз, коли мережі ще немає: показати, що вона є, але довірити не можна. */
  currentSsid: string | null;
  trusted: WebUiNetworkRow[];
}
