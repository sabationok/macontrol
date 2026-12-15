// Довідники мережевих з'єднань Web UI з Mac: тип шляху і провайдер, який його дає. З'єднання — пара `{ provider, type }`,
// а не одне злите ім'я (наприклад, не «webhooxy-tunnel»). Лише типи і константи, без залежностей.

/**
 * Тип з'єднання — що це за шлях:
 * - `direct` — напряму: цей Mac або LAN, провайдера немає;
 * - `relay` — агент і Web UI зустрічаються в relay-кімнаті провайдера, без відкритого порту;
 * - `tunnel` — провайдер виводить Web UI з Mac назовні (тунель або serve/funnel);
 * - `proxy` — запит з публічної адреси провайдера йде через нього до агента;
 * - `private-network` — доступ лише з пристроїв приватної мережі (tailnet).
 */
export const CONNECTION_TYPES = ['direct', 'relay', 'tunnel', 'proxy', 'private-network'] as const;
export type ConnectionType = (typeof CONNECTION_TYPES)[number];

/**
 * Провайдер — хто дає з'єднання: id, яким його зареєстрував свій модуль на сервері (`webhooxy`, `tailscale`, …). Підписи,
 * опис і які типи він дає — не тут, а в реєстрі сервера (`ConnectionsRegistry`), клієнти беруть їх із довідника модуля.
 */
export type ConnectionProvider = string;

/** Стан типу з'єднання в провайдера: пілюля і один рядок. */
export interface ConnectionProviderStatus {
  tone: 'accent' | 'green' | 'orange' | 'red' | 'gray' | 'indigo' | 'yellow';
  label: string;
  info: string;
}

/**
 * Одне з'єднання: тип і провайдер, який його дає. Обидві частини окремо, щоб тип не залежав від провайдера в назві.
 * Провайдера немає лише у `direct`.
 */
export interface Connection {
  type: ConnectionType;
  provider?: ConnectionProvider;
}

/** Підпис довідника: назва для людини і коротке пояснення. */
export interface ConnectionDictEntry {
  label: string;
  description: string;
}

export const CONNECTION_TYPE_DICT: Record<ConnectionType, ConnectionDictEntry> = {
  direct: { label: 'Напряму', description: 'Цей Mac або його локальна мережа; провайдера немає.' },
  relay: { label: 'Реле', description: 'Агент і Web UI зустрічаються в relay-кімнаті провайдера; відкритий порт не потрібен.' },
  tunnel: { label: 'Тунель', description: 'Провайдер виводить Web UI з Mac назовні: тунель або serve / funnel.' },
  proxy: { label: 'Проксі', description: 'Запити з публічної адреси провайдера йдуть через нього до агента.' },
  'private-network': { label: 'Приватна мережа', description: 'Доступ лише з пристроїв твоєї приватної мережі.' },
};

/**
 * Точки входу Web UI: за якою адресою відкривають веб. Це адреса, а не транспорт: як `web` (Vercel) сягає Mac, обирається
 * при вході зі з'єднань вище (`web.<type>.<provider>`). Підписи й іконки лише тут, сервер шле їх у dicts().
 */
export const ENTRY_POINTS = ['local', 'lan', 'tailnet', 'web'] as const;
export type EntryPoint = (typeof ENTRY_POINTS)[number];

export interface EntryPointDictEntry {
  label: string;
  symbol: string;
}

export const ENTRY_POINT_DICT: Record<EntryPoint, EntryPointDictEntry> = {
  local: { label: 'На цьому Mac', symbol: 'desktopcomputer' },
  lan: { label: 'Локальна мережа', symbol: 'wifi' },
  tailnet: { label: 'Tailscale', symbol: 'point.3.connected.trianglepath.dotted' },
  web: { label: 'Веб', symbol: 'cloud' },
};

/** Ключ з'єднання точки `web`: `<type>.<provider>` (`proxy.webhooxy`, `tunnel.cloudflare`). */
export type WebConnectionKey = `${ConnectionType}.${string}`;
