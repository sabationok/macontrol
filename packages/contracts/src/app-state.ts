// Нова форма AppState (docs/state-shape-spec.md, «Рішення реалізації»). Верхній рівень — власник: модуль або спільний
// предмет (`mac`, `server`, `permissions`, `notices`). Усередині модуля — вид даних: `settings` (збережене, вкладене за
// крапкою), `draft` (форма наступної сесії), `session` (поточний запуск), `live` (сирі показники), `view` (тексти й
// тони для вузлів), `charts`, `options` (динамічні варіанти). Ключ з крапкою всередині обʼєкта заборонено.
import type { ServerProcessState, GrantState, SudoersState, SessionPhase, SessionPlan, SessionCardState, SessionStartState, NoticesDismissed, SessionStateOf } from './state';
import type { PowerVariant } from './modules';
import type { BluetoothState, ThermalLevel } from './index';
import type { UiChartPoint, UiMenuItem, UiNotice, UiOption } from './ui';

/** Значення налаштування за джерелом живлення: `duration: { ac: 120, battery: 60 }`. */
export interface PowerPair<T> {
  ac: T;
  battery: T;
}

/** Поріг перегріву: `'disabled'` — не реагувати. */
export type ThermalStop = 'disabled' | 'serious' | 'critical';

/** Коли пишемо замір у статистику (налаштування `metrics.*` модуля mac). */
export type MetricsTracking = 'session' | 'always' | 'disabled';

/** Обʼєкт довільної глибини для налаштувань, що генеруються (команди й події Telegram, теми груп). */
export interface SettingsTree {
  [key: string]: string | number | boolean | null | SettingsTree;
}

/** Поточна сесія модуля разом із чинними налаштуваннями (`session.settings`). */
export type SessionOf<T, S> = (SessionStateOf<T> & { settings: S }) | null;

/** Дерево довідників: крапка в ID довідника — вкладеність (`connection.type` → `{ connection: { type: [...] } }`). */
export interface DictTree<T> {
  [key: string]: T[] | DictTree<T>;
}

/** Спільні гілки модуля. */
interface ModuleBranches {
  /** Динамічні варіанти (`<m>.options.<key>`); статичні — у layout вузла. */
  options?: DictTree<UiOption>;
  /** Динамічні довідники дій меню (`<m>.actions.<key>`, `UiDictRef.actions`). */
  actions?: DictTree<UiMenuItem>;
  /** Ряди графіків: `<m>.charts.<id>`. */
  charts?: Record<string, UiChartPoint[]>;
}

// ── Модулі з сесією ────────────────────────────────────────────────────────────────────────────────────────────

export interface AwakeSettings {
  /** Хвилини; `null` — без кінця. */
  duration: PowerPair<number | null>;
  /** Секунди; `'system'` — як у системі. */
  display: { off: PowerPair<number | 'system'> };
  lock: { lidClose: PowerPair<boolean> };
  stop: { thermal: PowerPair<ThermalStop>; battery: number };
  battery: { dim: boolean };
}

export type SessionMode = 'duration' | 'until';

export interface AwakeDraft {
  mode: SessionMode;
  until: string | null;
  start: { display: { off: boolean }; lock: boolean };
  /** Чинні значення наступної сесії. */
  settings: AwakeSettings;
}

export interface SessionViewBase {
  card: SessionCardState;
  plan: SessionPlan | null;
  start: SessionStartState;
  blocked: string | null;
  /** Кінець сесії `HH:MM` за годинником сервера (поле «До»); без сесії null. */
  endAt: string | null;
  /** День кінця (за годинником сервера) для підпису «Сьогодні / Завтра» під полем «До»; без сесії null. */
  endDay: 'today' | 'tomorrow' | null;
  /** Хвилин до кінця сесії для підпису «· 59 хв»; без сесії null. */
  endIn: number | null;
  /** Підказки під рядками налаштувань: `view.settings.<key>.hint`. */
  settings: Record<string, SettingsTree>;
}

export interface AwakeState extends ModuleBranches {
  settings: AwakeSettings;
  draft: AwakeDraft;
  session: SessionOf<{ until: string | null }, AwakeSettings>;
  view: SessionViewBase & { powerNow: Record<string, unknown> | null; summary: Record<string, unknown> };
  history: unknown[];
  log: unknown[];
}

export interface SleepSettings {
  /** Хвилини. */
  minutes: number;
  fadeSound: boolean;
  /** Відсоток заряду (лише від акумулятора); `'disabled'` — не присипляти. */
  sleepOnBattery: number | 'disabled';
  sleepOnHeat: PowerPair<ThermalStop>;
}

export interface SleepDraft {
  mode: SessionMode;
  until: string | null;
  settings: SleepSettings;
}

export interface SleepState extends ModuleBranches {
  settings: SleepSettings;
  draft: SleepDraft;
  session: SessionOf<{ sleepAt: string | null }, SleepSettings>;
  view: SessionViewBase & { summary: Record<string, unknown> };
  history: unknown[];
  log: unknown[];
}

/** Реєстр сесій: чи є зараз сесія і чия. Даних сесії тут немає. */
export interface SessionsRegistry {
  active: 'awake' | 'sleep' | null;
}

// ── Спільні предмети ───────────────────────────────────────────────────────────────────────────────────────────

export interface MacState extends ModuleBranches {
  /** Mac (воркер) звітує: без нього — false. */
  online: boolean;
  host: string;
  power: { battery: number | null; source: PowerVariant };
  thermal: ThermalLevel;
  lid: { closed: boolean };
  /** Лише локальним (scope local). */
  network: { wifi: { ssid: string | null } };
  display: { brightness: number | null };
  sleep: { blockedBy: 'awake' | 'other' | null };
  settings: {
    metrics: { cpu: MetricsTracking; memory: MetricsTracking; load: MetricsTracking; thermal: MetricsTracking };
    battery: { warn: number };
  };
  /** Тексти, іконки, `powerTab`, `powerBadge`. */
  view: Record<string, unknown>;
}

export interface MediaState extends ModuleBranches {
  live: { volume: number | null; muted: boolean };
  view: Record<string, unknown>;
}

export interface KeepersState extends ModuleBranches {
  /** Хвилини; `'unlimited'` — без обмеження. */
  settings: { maxHold: number | 'unlimited' };
  live: Record<string, unknown>;
  view: Record<string, unknown>;
}

/** Мережа з реєстру на сторінці мережі й у списку: `traffic.view.networks.<id>`. */
export interface TrafficNetworkView {
  name: string;
  /** Підказка під назвою; порожня, коли назву дала власна. */
  nameHint: string;
  /** Власна назва (порожня — як Wi-Fi): значення поля форми «Перейменувати». */
  own: string;
  kind: string;
  cost: string;
  costHint: string;
  ssids: string;
  seen: string;
}

/** Програма дня: `traffic.view.app.<key>` (сторінка програми — шаблон з параметром роуту). Цифри й графік — джерело `traffic.app`. */
export interface TrafficAppView {
  name: string;
  /** Розмір ліміту в МБ рядком або `off`. */
  limit: string;
}

export interface TrafficState extends ModuleBranches {
  /** `apps.count`: `'all'` — усі; `costly.limit`: `'unlimited'` — без ліміту. */
  settings: { apps: { count: number | 'all'; min: number }; economy: { on: boolean; when: string }; costly: { limit: number | 'unlimited' } };
  live: { counting: boolean; costlyLimit: boolean };
  /** Лише системні факти й рядки: цифри, списки й графіки — не стейт (джерела `traffic.overview|app|limits|networks`). */
  view: {
    network: { title: string; variant: string; text: string };
    app: Record<string, TrafficAppView>;
    /** Мапа за id мережі: рядок адресується шляхом із параметра маршруту. */
    networks: Record<string, TrafficNetworkView>;
  };
}

export interface MemoryState extends ModuleBranches {
  /** `plan.*`, `close.*`, `top.*`: числа; слова — `'all'` (`top.count`). */
  settings: { plan: Record<string, number | boolean>; close: Record<string, number | boolean>; top: Record<string, number | boolean | 'all'> };
  /** Сирий тиск; `none` — заміру ще немає. */
  live: { pressure: 'normal' | 'yellow' | 'red' | 'none' };
  /**
   * Лише назви для заголовків сторінок-шаблонів: за ключем програми, групи — за ключем групи. Цифри, графіки й списки
   * не стейт: джерела даних `memory.overview`, `memory.app`, `memory.group`, `memory.events`.
   */
  view: { names: Record<string, { title: string; groups: Record<string, string> }> };
}

export interface TelegramState extends ModuleBranches {
  /** Команди й події генеруються з реєстру: `commands.<name>`, `events.ending.awake: { on, lead }`. */
  settings: SettingsTree;
  bot: { username: string | null };
  live: { running: boolean; since: string | null };
  view: Record<string, unknown>;
}

export interface GroupsState extends ModuleBranches {
  /** Теми за джерелами: `topic.<src>`. */
  settings: SettingsTree;
  view: Record<string, unknown>;
}

export interface BotState extends ModuleBranches {
  settings: { remote: { tailscale: boolean; webhooxy: boolean } };
  view: Record<string, unknown>;
}

export interface WebuiState extends ModuleBranches {
  /** `sessions.sort`. */
  settings: { sessions: { sort: string } };
  live: Record<string, unknown>;
  view: Record<string, unknown>;
}

export interface RelayState extends ModuleBranches {
  /** `limits.*`: числа, `'default'` — як у webhooxy. */
  settings: { enabled: boolean; limits: Record<string, number | 'default'> };
  live: { status: string; viewerCount: number };
  view: Record<string, unknown>;
}

export interface TailscaleState extends ModuleBranches {
  settings: { enabled: boolean };
  live: { installed: boolean; running: boolean; serving: boolean };
  view: Record<string, unknown>;
}

export interface ProximityState extends ModuleBranches {
  settings: { enabled: boolean; device: string | null; range: number; delay: number; when: string };
  live: { bluetooth: BluetoothState | null; rssi: number | null; watching: boolean; lastLockAt: string | null };
  view: Record<string, unknown>;
}

export interface DebugState extends ModuleBranches {
  live: Record<string, unknown>;
  view: Record<string, unknown>;
}

export interface PermissionGrant<S, V extends 'privacy' | 'sudoers'> {
  state: S;
  via: V;
}

/** Модулі без власної форми (`guard`, `security`): що дає збирач. */
export interface GenericModuleState extends ModuleBranches {
  settings?: SettingsTree;
  view?: Record<string, unknown>;
}

export interface PermissionsState extends GenericModuleState {
  /** Один список: системні гранти macOS (`privacy`) і правила sudoers. */
  system: {
    location: PermissionGrant<GrantState, 'privacy'>;
    bluetooth: PermissionGrant<GrantState, 'privacy'>;
    sleepControl: PermissionGrant<SudoersState, 'sudoers'>;
    thermalRead: PermissionGrant<SudoersState, 'sudoers'>;
  };
  /** Перемикачі модулів: `permissions.modules.<m>`. */
  modules: Record<string, unknown>;
}

export interface NoticesState {
  dismissed: NoticesDismissed;
}

/** Сповіщення, яке каркас показує на вказаній сторінці. */
export interface UiPageBanner {
  id: string;
  page: string;
  tone: 'info' | 'warn' | 'accent';
  text: string;
  icon?: UiNotice['icon'];
  // TODO: додати dismiss для сповіщень, які можна закрити.
}

/** Стан процесу сервера та сповіщення його сторінок. */
export interface ServerState extends ServerProcessState {
  banners: UiPageBanner[];
}

/** Спільний стан MaControl, зібраний сервером із типів модулів. */
export interface AppState {
  sessions: SessionsRegistry;
  mac: MacState;
  media: MediaState;
  awake: AwakeState;
  sleep: SleepState;
  keepers: KeepersState;
  traffic: TrafficState;
  memory: MemoryState;
  telegram: TelegramState;
  groups: GroupsState;
  bot: BotState;
  webui: WebuiState;
  relay: RelayState;
  tailscale: TailscaleState;
  proximity: ProximityState;
  debug: DebugState;
  guard?: GenericModuleState;
  security?: GenericModuleState;
  permissions: PermissionsState;
  server: ServerState;
  notices: NoticesState;
}
