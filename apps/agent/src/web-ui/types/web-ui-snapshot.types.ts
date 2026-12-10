import type { SecretTimes } from '../../secrets/services/app-secrets';
import type { WebStoreState } from '../../web-store';
import type { EntryPoint, SecretSource } from '@macontrol/contracts';
import type { ServerWebInfo } from '@macontrol/contracts';

/** Адреса, за якою відкривається Web UI; `url: null` — зараз недоступна, `note` каже чому. */
export interface WebUiAddress {
  id: string;
  /** Точка входу, якій належить рядок. */
  entry: EntryPoint;
  label: string;
  symbol: string;
  url: string | null;
  /** Працює зараз (для з'єднання без адреси — воно ввімкнене). */
  up: boolean;
  note: string;
  /** Версія збірки вебу за цією адресою («1.3.0 (519) · c69b71b»); невідома — null. */
  version: string | null;
}

/** Жива вебсесія для сторінки «Вхід». */
export interface WebUiSessionRow {
  id: string;
  deviceName: string;
  /** Канал, через який сполучено пристрій сесії: `local` | `tailnet` | `remote`. */
  via: string;
  lastActiveAt: string;
  /** `null` — бездіяльність не гасить сесію. */
  expiresAt: string | null;
  entry: EntryPoint;
  /** Лише для `web`: `<type>.<provider>`. */
  connection: string | null;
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
  /** Пароль і ключ JWT: коли задали й змінили (`null` — невідомо або не було в цьому процесі). */
  passwordTimes: SecretTimes;
  /** Ключ JWT аппки (квитки входу у Web UI через relay): задано і звідки. */
  jwtKey: { configured: boolean; source: SecretSource };
  jwtKeyTimes: SecretTimes;
  remoteStore: WebUiRemoteStore;
  /** Сховище Web UI на Vercel: префікс сервера і стан підключення. */
  webStore: WebStoreState;
  devices: WebUiDeviceRow[];
  pendingRequests: number;
}
