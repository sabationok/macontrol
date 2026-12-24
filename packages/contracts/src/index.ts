// Спільні типи агента, Mac-аппки і Web UI. Лише типи і константи без залежностей.
import type { UiActionNotice } from './ui';
export * from './ui';
export * from './condition';
export * from './modules';
export * from './relay';
export * from './connections';
export * from './webhooks';
export * from './stats';
export * from './groups';
export * from './worker';
export * from './state';
export * from './app-state';
export * from './route';
export * from './page-id';
export * from './debug';
export * from './store';
export * from './data';
export * from './data-key';

export type PowerSource = 'AC' | 'BAT' | 'unknown';
export type ThermalLevel = 'nominal' | 'fair' | 'serious' | 'critical';
/** Звідки прийшла дія над сесією. */
export type SessionSource = 'mac' | 'telegram' | 'web';
export type SessionEventType = 'start' | 'restart' | 'stop';
export type CommandAction = 'start' | 'stop' | 'lock' | 'displayOff' | 'setting' | 'sleepTimer' | 'volume' | 'mute' | 'brightness';

/** Знімок стану Mac, який Mac-аппка шле агенту. */
export interface MacState {
  host: string;
  active: boolean;
  /** ISO, кінець сесії. */
  until: string | null;
  startedAt: string | null;
  duration: string | null;
  battery: number | null;
  power: PowerSource;
  thermal: ThermalLevel;
  lidClosed: boolean;
  sleepBlocked: boolean;
  /** Поточна мережа Wi-Fi, null без дозволу геолокації або без Wi-Fi. */
  ssid: string | null;
  appVersion: string;
  /** ISO, коли поставили таймер сну; null — таймера немає. */
  sleepStartedAt: string | null;
  /** ISO, коли таймер сну присипить Mac; null — таймера немає. */
  sleepAt: string | null;
  /** Гучність виходу 0…100; null — пристрій не дає її змінювати. */
  volume: number | null;
  muted: boolean;
  /** Яскравість вбудованого дисплея 0…100; null — його немає (кришка закрита, лише зовнішній монітор). */
  brightness: number | null;
}


export interface SessionRecord {
  id: number;
  startedAt: string;
  endedAt: string | null;
  duration: string | null;
  source: SessionSource;
  endReason: string | null;
  batteryStart: number | null;
  batteryEnd: number | null;
}

/** Сесія таймера сну: поставили → Mac заснув, скасували або замінили сесією Awake. */
export interface SleepTimerRecord {
  id: number;
  startedAt: string;
  sleepAt: string;
  minutes: number;
  endedAt: string | null;
  source: SessionSource;
  endReason: string | null;
}

/** Подія таймера сну від Mac-аппки. `silent` — записати в історію, але не слати в Telegram (перезапуск). */
export interface SleepTimerEvent {
  event: 'start' | 'stop';
  at: string;
  startedAt: string;
  sleepAt: string;
  minutes: number;
  source: SessionSource;
  reason?: string | null;
  silent: boolean;
}

export interface LogRecord {
  id: number;
  at: string;
  text: string;
}

export interface CommandRequest {
  action: CommandAction;
  /** Для start: 30m, 1h, 2h… Без нього Mac бере тривалість за замовчуванням. */
  duration?: string;
  /**
   * Для setting: ключ `<module>.<key>` і нове значення, яке Mac має застосувати в себе.
   * Для sleepTimer — хвилини до сну (0 скасовує), volume / brightness — 0…100, mute — boolean.
   */
  key?: string;
  value?: string | number | boolean;
}

/**
 * Наступний крок для клієнта: дія, а не сторінка. Яку сторінку відкрити, вирішує клієнт (мапа кроків у вебі).
 * `auth/login` — потрібен вхід (підписом паролю); `pair/scan` — пристрій не сполучений, треба відсканувати QR на Mac.
 */
export type AppNextStep = { type: 'auth'; action: 'login' } | { type: 'pair'; action: 'scan' };

/** Відповідь API агента. */
export interface AppResponse<T> {
  ok: boolean;
  data?: T;
  error?: { code: string; message: string };
  next?: AppNextStep;
}

/** Таймаути бездіяльності вебсесії, хвилини (вибирається при вході). */
export const WEB_SESSION_IDLE_OPTIONS = [2, 5, 10] as const;
/** Бездіяльність до виходу, хвилини (1 хв … 24 год за налаштуванням точки входу); старі пресети 2 / 5 / 10 лишаються в `WEB_SESSION_IDLE_OPTIONS`. */
export type WebSessionIdleMinutes = number;

/** Кука вебсесії: HttpOnly, opaque-токен; сесію веде агент у SQLite. */
export const WEB_SESSION_COOKIE = 'mc_session';

/** `GET /api/auth/session`. Для agent (Bearer) сесії немає: обидва поля null. */
export interface WebSessionInfo {
  idleMinutes: WebSessionIdleMinutes | null;
  expiresAt: string | null;
}

/**
 * `POST /api/auth/challenge`: одноразовий виклик `auth-by-sign` (v1) для входу підписом. Пароль не їде нікуди: браузер
 * рахує з нього ключ (PBKDF2 → HKDF → Ed25519) і підписує виклик. Нічого секретного тут немає.
 */
export interface WebSignChallenge {
  id: string;
  nonce: string;
  server: string;
  purpose: string;
  subject: string;
  expiresAt: number;
  kdf: { alg: 'PBKDF2-SHA256'; iterations: number; salt: string };
}

/** `POST /api/auth/login`: `proof` — `v1.<id виклику>.<підпис>`. */
export interface WebLoginBody {
  proof: string;
  idleMinutes: WebSessionIdleMinutes;
}

/** Рядки протоколу Mac-аппка ↔ агент (JSON lines через stdin/stdout). */
export type MacToAgentMessage =
  | { type: 'state'; data: MacState }
  | { type: 'log'; data: { at: string; text: string } }
  | {
      type: 'session';
      data: {
        event: SessionEventType;
        at: string;
        source: SessionSource;
        duration?: string;
        battery?: number | null;
        reason?: string;
      };
    }
  | { type: 'sleepTimer'; data: SleepTimerEvent }
  /** Натискання в SwiftUI-рендерері: агент виконує його так само, як з вебу. */
  | { type: 'event'; data: import('./ui').UiEvent }
  /** Аппка відкрила сторінку: сервер відповідає `layout.page` / `layout.notModified` і далі шле її зміни. */
  | { type: 'layout.get'; data: import('./ui').UiLayoutRequest }
  /** Дані джерела вузла `data` (як `GET /api/ui/data/:source`): відповідь `data.value` / `data.notModified`. */
  | { type: 'data.get'; data: import('./data').UiDataGet }
  /** Підписка на джерела видимих вузлів: далі лише їхні `data.stale`. */
  | { type: 'data.watch'; data: import('./data').UiDataWatch }
  | { type: 'data.unwatch'; data: import('./data').UiDataUnwatch }
  /** Повний стейт ще раз: аппка побачила пропуск `rev` (або щойно підключилась і нічого не має). */
  | { type: 'state.get'; data: Record<string, never> }
  /** Сторінка «Пристрої» в Mac-аппці: попросити свіжий знімок або відкликати пристрій. */
  | {
      type: 'devices';
      data:
        | { action: 'refresh' }
        | { action: 'revoke'; id: number }
        /** Відповідь на «Це ви?» для пристрою, що відкрив посилання з QR. */
        | { action: 'answer'; requestId: string; approve: boolean }
        /** «Новий код»: старі коди перестають діяти, обидва посилання (локальне й дистанційне) отримують нові. */
        | { action: 'newCode' };
    }
  /** Аппка переписала ~/.config/awake/relay.env: агент перечитує ключі й перепідключає webhooxy. Значень тут немає. */
  | { type: 'relayEnv'; data: { action: 'reload' } }
  /** Аппка переписала ~/.config/awake/envify.env або просить оновити: агент заново тягне змінні з Envify. */
  | { type: 'envify'; data: { action: 'reload' } }
  /** Лише стара аппка (archive/mac-old): Bluetooth тепер сканує воркер (WorkerToServerMessage `proximity`). TODO(cutover): прибрати. */
  | { type: 'proximity'; data: ProximityReport }
  /** Вебхуки webhooxy: аппка зберігає форму з модалки, вмикає, вимикає, прибирає. Секрети сюди не йдуть. */
  | { type: 'webhooks'; data: import('./webhooks').WebhookAction }
  /** Сторінка «Сервер» відкрилась або змінився період: агент шле графіки й далі live-тіки цього періоду. */
  | { type: 'serverCharts'; data: { period: StatsPeriod } }
  /** Лише стара аппка (archive/mac-old): назву Wi-Fi тепер дає воркер (WorkerState.ssid). TODO(cutover): прибрати. */
  | { type: 'wifi'; data: { ssid: string | null } };

/** Дозволи, якими володіє сервер: що видано в системі (перевіряє воркер) і що вимкнено окремим модулям. */
export interface PermissionsSnapshot {
  /** Дозволи, видані в системі (правила sudoers): `sleepControl`, `thermalRead`. */
  granted: string[];
  /** Вимкнені перемикачі «Дозволено модулю». */
  denied: { module: string; permission: string }[];
}

/** Стан Bluetooth на Mac. `unauthorized` — macOS не дала воркеру (MaControl Worker) доступ. */
export type BluetoothState = 'on' | 'off' | 'unauthorized' | 'unsupported' | 'unknown';

/** Пристрій, який Mac бачив за останні секунди. `id` — ідентифікатор CoreBluetooth, стабільний для цього Mac. */
export interface NearbyDevice {
  id: string;
  name: string;
  /** Згладжений сигнал, dBm (−40 поруч, −90 ледь видно). */
  rssi: number;
}

export interface ProximityReport {
  bluetooth: BluetoothState;
  devices: NearbyDevice[];
}

/** `layout.updated`: є новіша структура сторінки. */
export interface UiLayoutUpdated {
  /** Сторінка; `''` — індекс роутів (shell), лише в живому каналі Web UI: аппці shell приходить сам. */
  pageId: string;
  rev: string;
  /** Тягнути одразу, без кліку. */
  auto: boolean;
}

export type AgentToMacMessage =
  | { type: 'ready'; data: { port: number } }
  /** Дозволи від сервера: на старті й після кожної зміни, хто б її не зробив. */
  | { type: 'permissions'; data: PermissionsSnapshot }
  /** Лише аппці-клієнту (standalone): стан Mac і сесій, щоб меню-бар показував те саме, що й сервер. */
  | { type: 'state'; data: MacState }
  | { type: 'command'; data: CommandRequest & { id: string; source: SessionSource } }
  /** Індекс роутів (scope mac): при підключенні (останній повторюється новому клієнту) і коли змінився `rev`. */
  | { type: 'shell'; data: import('./ui').UiShell }
  /** Сторінка таблицею вузлів: лише відповідь на `layout.get`. Сам сервер сторінок не шле. */
  | { type: 'layout.page'; data: import('./ui').UiPageLayout }
  /**
   * Структура відкритої (чи закешованої) сторінки змінилась: новий `rev`, без вузлів. Аппка тягне її `layout.get`
   * одразу, якщо `auto` (налаштування «Автооновлення UI»), інакше пропонує оновити кліком.
   */
  | { type: 'layout.updated'; data: UiLayoutUpdated }
  /** `ifRev` з `layout.get` збігся: сторінка та сама. */
  | { type: 'layout.notModified'; data: { pageId: string; rev: string } }
  /** Сторінки з таким id немає (модуль вимкнули, стара адреса). */
  | { type: 'layout.notFound'; data: { pageId: string } }
  /** Відповідь на `data.get`: значення джерела з `rev`. */
  | { type: 'data.value'; data: import('./data').UiDataReply }
  /** `ifRev` з `data.get` збігся: значення те саме. */
  | { type: 'data.notModified'; data: import('./data').UiDataNotModified }
  /** Джерело змінилось: лише підписнику цього джерела (`data.watch`); клієнт перезапитує `data.get`. */
  | { type: 'data.stale'; data: import('./data').UiDataStale }
  /** AppState (scope mac) повністю: новому клієнту при підключенні і на `state.get`. */
  | { type: 'state.full'; data: import('./state').StateFull }
  /** Зміна AppState: `rev` +1 до попереднього; пропуск — аппка шле `state.get`. */
  | { type: 'state.patch'; data: import('./state').StatePatch }
  /** Тост від сервера (сесію перезапущено, зупинено): текст вирішує сервер. */
  | { type: 'notify'; data: import('./state').UiNotify }
  /** Усі налаштування модулів `<module>.<key>` → значення: Mac застосовує їх у себе. */
  | { type: 'settings'; data: Record<string, import('./modules').SettingValue> }
  /** Сполучені пристрої і поточне посилання сполучення: лише для Mac-аппки, у веб не йде. */
  | { type: 'devices'; data: DevicesSnapshot }
  /** Звідки агент узяв ключі (Envify, relay.env, process.env) і стан Envify: лише для Mac-аппки, без секретів. */
  | { type: 'secrets'; data: SecretsSnapshot }
  /** Вебхуки з SQLite агента зі станом і лічильниками: на старті й після кожної зміни. */
  | { type: 'webhooks'; data: { webhooks: import('./webhooks').WebhookInfo[] } }
  /** Сам інстанс сервера агента (процес, навантаження, порти, звідки віддає веб): на старті й раз на 10 с. Лише для Mac-аппки. */
  | { type: 'serverCharts'; data: ServerCharts }
  | { type: 'serverChartsTick'; data: ServerChartsTick }
  /** Live-тік графіків відкритих у Mac сторінок (статистика): поточний бакет кожного графіка, раз на 10 с. */
  | { type: 'chartTick'; data: ChartTick };

/**
 * Поточний бакет графіків одного вікна періоду: id рядка `chart` (`UiNodeRow.id`) → точки серій. Аппка замінює точки
 * з тим самим `start` і серією або дописує їх і відкидає все раніше `from`. Веб тіків не отримує: він опитує сторінку.
 */
export interface ChartTick {
  from: string;
  points: Record<string, import('./ui').UiChartPoint[]>;
}

/** Період графіків статистики: Година (хвилинні бакети), Сьогодні (години), 7 і 30 днів (дні). */
export type StatsPeriod = 'hour' | 'today' | 'week' | 'month';

/** Графіки сторінки «Сервер» за період: навантаження (середнє за бакет), запити, помилки, старти. */
export interface ServerCharts {
  period: StatsPeriod;
  /** Вікно [from, to): усі бакети, порожні теж. */
  from: string;
  to: string;
  charts: import('./ui').UiChart[];
}

/**
 * Live-тік: лише поточний бакет кожного графіка (id графіка → точки серій). Аппка замінює ним бакет з тим самим
 * початком або дописує новий і відкидає все раніше `from` (вікно «Година» зсувається).
 */
export interface ServerChartsTick {
  period: StatsPeriod;
  from: string;
  points: Record<string, import('./ui').UiChartPoint[]>;
}

/** Звідки агент роздає локальний Web UI. `published` — `scripts/publish-web-local.sh`, `bundle` — збірка в аппці. */
export interface ServerWebInfo {
  source: 'published' | 'bundle' | null;
  dir: string | null;
  /** Коли зібрано (mtime index.html). */
  builtAt: string | null;
  /** Паспорт збірки вебу (`build-info.json` поруч з index.html): версія, номер, коміт. Немає паспорта — null. */
  version?: string | null;
  buildNumber?: string | null;
  commit?: string | null;
}

/** Навантаження процесу агента за останній інтервал знімка. */
export interface ServerUsage {
  /** CPU процесу, % одного ядра за інтервал. */
  cpu: number;
  /** Пам'ять процесу (RSS), байти. */
  rss: number;
  /** Зайнята купа V8, байти. */
  heapUsed: number;
  /** loadavg Mac за 1 хв. */
  load: number;
}

/** Інстанс сервера агента: не бізнес-логіка (вона — сторінки модуля «Агент»), а сам процес. */
export interface ServerInfo {
  pid: number;
  /** Версія Node (`v26.13.1`). */
  node: string;
  stage: string;
  startedAt: string;
  usage: ServerUsage;
  ports: { https: number; http: number; tailnet: number };
  web: ServerWebInfo;
  stats: ServerStats;
}

/** Лічильники сервера зі stats-рушія (UTC-день). */
export interface ServerStats {
  /** Шлях (`loopback` | `lan` | `tailnet`) → клас відповіді (`2xx`…) → запити. */
  requests: import('./stats').StatTotals;
  starts: { today: number; total: number };
}

/** Звідки взявся ключ: process.env, Envify, файл у ~/.config/awake, або його немає. */
export type SecretSource = 'env' | 'envify' | 'file' | null;

/** Стан Envify в агенті. `off` — токена немає. */
export interface EnvifyStatus {
  state: 'off' | 'loading' | 'ok' | 'error';
  /** Envify цього stage. */
  url: string | null;
  error: string | null;
  /** Скільки змінних прийшло з Envify. */
  count: number;
  loadedAt: string | null;
}

/** Один ключ: ім'я змінної, звідки він і значення (для секретів завжди null). */
export interface SecretKeyInfo {
  name: string;
  source: SecretSource;
  secret: boolean;
  value: string | null;
}

export interface SecretsSnapshot {
  envify: EnvifyStatus;
  /** Глобальні секрети аппки (токен воркспейсу webhooxy, ключ JWT): лише звідки, без значень. */
  keys: SecretKeyInfo[];
}

/** Сполучений браузер: токен лежить лише в ньому, тут опис і коли його бачили. */
export interface DeviceInfo {
  id: number;
  /** Назва для людей: власна (`label`), інакше коротко з User-Agent: «Chrome · macOS». */
  name: string;
  /** Власна назва, яку дав пристрою власник; null — не задана. */
  label?: string | null;
  userAgent: string | null;
  createdAt: string;
  lastSeenAt: string | null;
  /** Яким шляхом сполучили. */
  via: DevicePairingMode;
  controlAllowedAt?: string | null;
  pairedBy?: 'mac' | 'local' | PairingAdapter;
  externalId?: number | null;
  /** Перевизначення «Сесії» пристрою (хвилини); null — налаштування входу точки. */
  idleMinutes?: number | null;
  rememberMinutes?: number | null;
}

/**
 * Як пристрій заходить на Mac. `local` — напряму по http у локальній мережі;
 * `tailnet` — через Tailscale (`tailscale serve`, https на `*.ts.net`) з будь-якої мережі, лише пристрої власника;
 * `remote` — через Web UI на Vercel і relay webhooxy (вимкнений, поки webhooxy вимкнено в агенті).
 */
export type DevicePairingMode = 'local' | 'tailnet' | 'remote';

/**
 * Посилання для сполучення нового пристрою або чому його зараз немає.
 * `noNetwork` — для local; `tailnetOff` — Tailscale не запущений або serve вимкнений, для tailnet;
 * `relayOff` — relay вимкнений або не налаштований, `disabled` — webhooxy вимкнено в агенті зовсім, для remote.
 */
export type DevicePairing =
  | { url: string; expiresAt: string }
  | { url: null; reason: 'noNetwork' | 'tailnetOff' | 'relayOff' | 'disabled' };

export type PairingAdapter = 'telegram';

export interface PairingConfirmation {
  adapter: 'mac' | PairingAdapter;
  title: string;
  hint: string;
  link?: string;
  /** Пояснення перед переходом по `link` (діалог у Web UI). */
  notice?: UiActionNotice;
}

/** Пристрій відкрив посилання з QR і чекає, поки на Mac підтвердять, що це ти. */

export interface DevicePairingRequest {
  id: string;
  name: string;
  userAgent: string | null;
  createdAt: string;
  /** Після цього запит без відповіді протухає. */
  expiresAt: string;
  via: DevicePairingMode;
  /** Короткий код запиту «Сполучити кодом»: Mac показує його, щоб власник звірив з кодом на екрані пристрою. Для QR немає. */
  code?: string;
  claimedBy?: { adapter: PairingAdapter; externalId: number; username: string | null; name: string };
}

export interface DevicesSnapshot {
  devices: DeviceInfo[];
  requests: DevicePairingRequest[];
  /** Одне посилання на кожен шлях. Коди окремі: локальний код не приймається через relay і навпаки. */
  pairing: Record<DevicePairingMode, DevicePairing>;
}

/**
 * Дозвіл нових пристроїв з Web UI (`GET api/devices/approvals`): чи може цей браузер відповідати на «Це ви?» за
 * налаштуванням своєї точки входу, запити, що чекають, і посилання з кодом для цієї ж точки. Не дозволено —
 * `allowed: false`, без запитів і посилання.
 */
export interface DevicePairingApprovals {
  allowed: boolean;
  requests: DevicePairingRequest[];
  /** Посилання сполучення для точки, з якої відкрито Web UI; null, коли відповідати звідси не можна. */
  link: DevicePairing | null;
  /** Речення сервера, чому немає QR (не дозволено звідси, канал не працює); null, коли посилання є. */
  note: string | null;
}

/**
 * Сторінка «Сполучити новий» у Web UI (`web-ui.devices.pair`): назву і місце дає сервер, вміст (QR, код, посилання)
 * малює клієнт з `GET api/devices/approvals`, бо посилання своє для точки входу браузера.
 */
export const WEB_UI_PAIR_PAGE = 'web-ui.devices.pair';

/** Відповідь на запит з Web UI: «Дозволити» чи «Відхилити». Перша відповідь (з будь-якого клієнта) виграє. */
export interface DevicePairingAnswerBody {
  approve: boolean;
}

/** Яким шляхом запит дійшов до агента: цей Mac (loopback), інша адреса LAN чи tailnet. Web UI вибирає за цим вхід. */
export interface AccessPathInfo {
  path: 'loopback' | 'lan' | 'tailnet';
  confirm: PairingConfirmation[];
}

/** Запит на сполучення кодом: пристрій показує `code` і чекає, поки на Mac звірять його і натиснуть «Дозволити». */
export interface DevicePairingCodeStart {
  requestId: string;
  code: string;
  confirm: PairingConfirmation[];
}

/** Тіло входу паролем з браузера на цьому Mac. */
export interface DeviceLocalLoginBody {
  password: string;
}

/** Вхід паролем з браузера на цьому Mac: агент ставить кукі сесії, у відповіді лише id пристрою. */
export interface DeviceLocalLogin {
  deviceId: number;
}

/**
 * `POST /api/devices/pair`. `key` — публічний Ed25519-ключ пристрою (base64url), обов'язковий для локального
 * сполучення: ним пристрій потім підписує кожен шифрований канал. Через Tailscale не потрібен.
 */
export interface DevicePairBody {
  code: string;
  key?: string;
}

export interface DevicePairingPoll {
  status: 'pending' | 'approved' | 'denied' | 'expired';
  /**
   * Лише для локального сполучення: id пристрою, яким браузер далі підписує кожен канал. Перша сесія приходить
   * разом (як через Tailscale), тож одразу після «Дозволити» Web UI відкривається без пароля.
   */
  deviceId?: number;
}


/**
 * Префікс усіх ключів MaControl у Redis. База Upstash спільна з іншими проєктами (envify),
 * тож ключ без префікса не пишемо: новий ключ — лише як `${REDIS_KEY_PREFIX}<name>`.
 */
export const REDIS_KEY_PREFIX = 'macontrol:';

