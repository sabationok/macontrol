import type { StatePatch } from './state';

/**
 * Міні-стор на Vercel (spec `docs/web-connect-spec.md`): простори ключів (префікси) в Upstash, які видає Next.js.
 * Клієнт (агент) шле масив команд у свій префікс; ключі в командах — відносно префікса, сервер сам додає префікс
 * і пускає лише команди зі списку. Доступ — токен префікса, який видає OAuth-подібний флоу з PKCE.
 */

/** Одна команда Redis: ім'я і аргументи; ключі — відносно префікса. */
export type StoreCommand = [string, ...(string | number)[]];

export interface StoreExecBody {
  commands: StoreCommand[];
  /** true — усі команди однією транзакцією (MULTI/EXEC). */
  atomic?: boolean;
}

/** Результат кожної команди на своєму місці: `result` або `error`, як у пайплайні Upstash. */
export type StoreExecResult = { result: unknown } | { error: string };

export interface StoreExecResponse {
  results: StoreExecResult[];
}

/** `POST /api/store/token`: обмін одноразового коду на токен префікса (RFC 7636, S256). */
export interface StoreCodeGrantBody {
  grant_type: 'authorization_code';
  code: string;
  code_verifier: string;
  redirect_uri: string;
}

/**
 * `POST /api/store/token` без браузера: пароль префікса → токен. `create` — створити префікс, якщо його ще немає
 * і є вільне місце (так сервер MaControl підключає себе сам).
 */
export interface StorePasswordGrantBody {
  grant_type: 'password';
  prefix: string;
  password: string;
  client_name?: string;
  create?: boolean | { ttlDays?: number };
  /** Ключ резерву (`STORE_RESERVE_KEY` сайту): без нього префікс stage (`STORE_STAGE_PREFIX`) не створити. */
  reserve_key?: string;
}

export type StoreTokenBody = StoreCodeGrantBody | StorePasswordGrantBody;

/** `POST /api/store/password` з токеном префікса: новий пароль префікса одразу, старий не потрібен. */
export interface StorePasswordBody {
  password: string;
}

export interface StoreTokenResponse {
  access_token: string;
  token_type: 'Bearer';
  prefix: string;
  /** TTL префікса за замовчуванням у секундах: стільки живе запис без явного TTL. */
  default_ttl: number;
}

/** Параметри сторінки `/app/connect`, з якими клієнт відкриває браузер. */
export interface StoreAuthorizeQuery {
  prefix: string;
  redirect_uri: string;
  state: string;
  code_challenge: string;
  code_challenge_method: 'S256';
  /** Як назвати клієнта в списку токенів (напр. «MaControl на MacBook»); до вісімдесяти символів. */
  client_name?: string;
}

/** Помилки стору — `{ code, message }`, як у агента. */
export type StoreErrorCode =
  | 'BAD_REQUEST'
  | 'UNAUTHORIZED'
  | 'INVALID_PASSWORD'
  | 'TOO_MANY_ATTEMPTS'
  | 'PREFIX_NOT_FOUND'
  | 'PREFIX_EXISTS'
  | 'PREFIX_LIMIT'
  | 'PREFIX_RESERVED'
  | 'COMMAND_NOT_ALLOWED'
  | 'INVALID_GRANT'
  | 'STORE_UNAVAILABLE';

export interface StoreError {
  code: StoreErrorCode;
  message: string;
}

export interface StorePrefixInfo {
  name: string;
  createdAt: string;
}

export interface StorePrefixList {
  prefixes: StorePrefixInfo[];
  /** Скільки ще можна створити («довіра першим»). */
  free: number;
}

export interface StoreTokenInfo {
  id: string;
  createdAt: string;
  label: string | null;
}

export interface StorePrefixDetails extends StorePrefixInfo {
  defaultTtl: number;
  tokens: StoreTokenInfo[];
}

export interface StoreKeysPage {
  keys: { key: string; type: string; ttl: number }[];
  /** '0' — кінець. */
  cursor: string;
}

export const STORE_MAX_PREFIXES = 3;
export const STORE_DEFAULT_TTL_SECONDS = 90 * 24 * 3600;
export const STORE_PREFIX_PATTERN = /^[a-z0-9][a-z0-9-]{1,31}$/;
export const STORE_MIN_PASSWORD = 12;

/**
 * Stage сервера MaControl, що має свій префікс у сховищі (owner, 2026-12-16, `state-shape-spec.md` 4б.13): прев'ю-сервер
 * публікує у сховище прев'ю-вебу, як dev-сервер у dev-веб; копії dev у прев'ю більше немає.
 */
export type StoreStage = 'dev' | 'production' | 'preview';

/**
 * Один префікс на stage (owner, 2026-12-03): сайт stage читає лише його, агент того stage пише лише в нього. Обидва
 * беруть назву звідси, не з коду сторінки й не з браузера.
 */
export const STORE_STAGE_PREFIX: Record<StoreStage, string> = {
  dev: 'macontrol-dev',
  preview: 'macontrol-preview',
  production: 'macontrol-production',
};

/**
 * TTL даних префікса stage, у днях (owner, 2026-12-05): задає stage, а не той, хто створив префікс. Кожне читання сайтом
 * свого stage і кожен запис сервера продовжують ключ на цей строк, тож живий stage свої дані не губить; покинутий —
 * вичищається сам. Dev коротший: там лише перевірки.
 */
export const STORE_STAGE_TTL_DAYS: Record<StoreStage, number> = {
  dev: 14,
  preview: 14,
  production: 90,
};

/** TTL префікса stage в секундах; для звичайного префікса — `null` (свій TTL з налаштувань префікса). */
export function storeStageTtlSeconds(name: string): number | null {
  const stage = (Object.keys(STORE_STAGE_PREFIX) as StoreStage[]).find((s) => STORE_STAGE_PREFIX[s] === name);
  return stage ? STORE_STAGE_TTL_DAYS[stage] * 24 * 3600 : null;
}

/**
 * Префікси stage зарезервовані: їх читає сайт, тож хто створив префікс, той і малює інтерфейс. Створити такий
 * префікс можна лише з ключем резерву сайту (сервер MaControl свого stage), не зі сторінки «Сховище» чи Connect.
 */
export const isReservedStorePrefix = (name: string): boolean =>
  Object.values(STORE_STAGE_PREFIX).includes(name);

/**
 * Ключі UI всередині префікса (сховище саме дописує `macontrol:store:data:<префікс>:`). `shell` — індекс роутів,
 * `page(id)` — одна сторінка (`UiPageLayout`), `state` — AppState.
 */
export const STORE_UI_KEYS = {
  /** Лише сервер зберігає ревізії на сайті { shell: string; pages: { id: string; rev: string }[] }. Клієнти їх не читають. */
  revs: 'ui:revs',
  shell: 'ui:shell',
  page: (pageId: string) => `ui:page:${pageId}`,
  state: 'ui:state',
  pulse: 'ui:pulse',
} as const;

export interface UiStoreRevs {
  shell: string;
  /** Список, не мапа: id сторінки — крапковий шлях, ключем обʼєкта не буває. */
  pages: { id: string; rev: string }[];
}

export const UI_PULSE_MS = 30_000;
export const UI_PULSE_TIMEOUT_MS = 3 * UI_PULSE_MS;

export function STORE_UI_CHANNEL(prefix: string): string {
  return `${prefix}:ui:events`;
}

export type UiStoreEvent =
  | ({ type: 'state.patch'; from: number } & Pick<StatePatch, 'rev' | 'ops'>)
  | { type: 'pulse'; at: string }
  | { type: 'layout.changed'; rev: string };
