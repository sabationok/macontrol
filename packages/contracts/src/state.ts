// Спільний стан MaControl (скіл `sdui` «State, bind, show»; MaControl — docs/sdui.md). Сервер — єдиний власник: збирає AppState, шле його
// клієнтам повністю при підключенні й далі патчами з `rev`. Клієнти тримають копію і рахують стан кожного
// компонента з його `bind`, тож layout сторінок більше не несе значень і не перезбирається на кожну зміну.
import type { PowerSource, ServerInfo, ThermalLevel } from './index';
import type { SettingValue } from './modules';
import type { MacPermission, UiMenuItem, UiOption } from './ui';

/** Стан процесу сервера в AppState: без вебу й лічильників (вони для сторінок і графіків). */
export type ServerState = Pick<ServerInfo, 'pid' | 'node' | 'stage' | 'startedAt' | 'usage' | 'ports'>;

/** Дозвіл macOS (TCC), який видає система воркеру. `requesting` — вікно macOS зараз відкрите. */
export type GrantState = 'granted' | 'denied' | 'notDetermined' | 'restricted' | 'requesting';

/** Правило sudoers із фіксованою командою: є або немає. */
export type SudoersState = 'granted' | 'missing';

export interface AppState {
  permissions: {
    /** Геолокація: без неї macOS не віддає назву Wi-Fi. */
    location: GrantState;
    bluetooth: GrantState;
    system: Record<MacPermission, SudoersState>;
  };
  sessions: {
    awake: SessionStateOf<{ until: string | null }> | null;
    sleeper: SessionStateOf<{ sleepAt: string | null }> | null;
  };
  system: {
    /** Mac (воркер) звітує: без нього — false, сесію не почати, дії над Mac сірі. */
    online: boolean;
    /** Назва Mac; без звіту — «Mac». */
    host: string;
    battery: number | null;
    power: PowerSource;
    thermal: ThermalLevel;
    lidClosed: boolean;
    ssid: string | null;
    volume: number | null;
    muted: boolean;
    brightness: number | null;
    /** Mac зараз не засинає (pmset SleepDisabled): під час сесії Awake і коли сон лишився вимкненим поза нею. */
    sleepBlocked: boolean;
    /** Похідне від сервера: сон вимкнено, а сесії Awake немає (збій, скрипт) — показати «Повернути сон». */
    sleepBlockedOutside: boolean;
  };
  /** Сам процес сервера: для всіх клієнтів, не лише Mac; порти — тільки локальним. */
  server: ServerState;
  /** Налаштування модулів: `modules.<module>.<key>`. */
  modules: Record<string, Record<string, SettingValue>>;
  /**
   * Діючі для сесії значення модулів, що мають сесії (Awake, Sleeper): `sessionSettings.<module>.<key>`, де key — уже
   * з джерелом живлення (`durationBattery`). Перевизначення сесії або значення за замовчуванням, плюс підпис
   * «<значення модуля> — за замовчуванням». Сторінка несе лише шлях, тож зміна не міняє layout.
   */
  sessionSettings: Record<string, Record<string, SessionSettingState>>;
  /** Те саме для поточного джерела живлення під ключем визначення (`duration`) і з ключем, куди писати. */
  sessionSettingsNow: Record<string, Record<string, SessionSettingState & { key: string }>>;
  /**
   * Живі значення сторінок модуля (`live.<module>.<key>`), готові до показу: текст рядка («66% · від батареї»), іконка,
   * статус, рядки списку. Їх рахує модуль (`MacModule.live`), вузли беруть їх через `bind`, тож layout сторінки від них
   * не залежить і не перезбирається (owner, 2026-12-05: сервер не шле сторінки, лише стан).
   */
  live: Record<string, Record<string, LiveValue>>;
  /** Довідники варіантів і дій за ID (`UiDictRef`): статичні (сервер, модулі) чи з даних. Без них — запасні з розмітки. */
  dicts?: AppDicts;
  /**
   * Точки графіків сторінок (`charts.<module>.<вузол>`): вузол `chart` бере їх через `bind`, layout точок не несе.
   * Рахує сервер раз на тік і на зміну даних модуля.
   */
  charts?: Record<string, Record<string, import('./ui').UiChartPoint[]>>;
}

/** Довідники AppState: `options.<id>` — варіанти селектів і вкладок, `actions.<id>` — дії меню. */
export interface AppDicts {
  options: Record<string, UiOption[]>;
  actions: Record<string, UiMenuItem[]>;
}

/**
 * Посилання вузла на довідники: `options` — ID довідника варіантів (у контрол рядка чи сам select), `actions` — ID
 * довідника дій, `available` — шлях у AppState до масиву ID дій, доступних зараз (немає — усі дії довідника).
 */
export interface UiDictRef {
  options?: string;
  actions?: string;
  available?: string;
  /**
   * Параметри дій саме цього вузла (`{ id: 7 }`): довідник один на всі мережі, тож дія бере їх звідси. Вони ж
   * підставляються в `{ключ}` шляху `bind` поля форми (`live.traffic.network{id}Own`).
   */
  params?: Record<string, string | number>;
}

/** Значення налаштування для сесії і підпис значення модуля під ним. */
export interface SessionSettingState {
  value: SettingValue;
  hint: string;
}

/** Значення в `live`: текст, число, прапорець, null або готовий до показу обʼєкт (іконка, статус, рядки списку). */
export type LiveValue = string | number | boolean | null | object;

/**
 * Що запустить «Старт» без сесії (`live.<module>.plan`): тривалість (`seconds`) або час кінця (`clock`, HH:MM). Таймер
 * клієнта сам рахує з годинника кінець або залишок, тож сторінка не міняється щохвилини.
 */
export type SessionPlan = { seconds: number } | { clock: string };

/** Яку картку сесії показати (`live.<module>.card`): Mac офлайн, без сесії, сесія йде або на паузі. */
export type SessionCardState = 'offline' | 'idle' | 'session';

/**
 * Чи можна натиснути «Старт» (`live.<module>.start`): `enabled`; `disabled` — Mac офлайн або бракує дозволу (причина
 * в `live.<module>.blocked`); `none` — сесія йде, кнопки «Старт» немає.
 */
export type SessionStartState = 'enabled' | 'disabled' | 'none';

// ── Шляхи ──────────────────────────────────────────────────────────────────────────────────────────────────────

type Prev = [never, 0, 1, 2, 3, 4];

/** Усі шляхи до листків і проміжних вузлів `T` через крапку: `permissions.bluetooth`, `modules.${string}.${string}`. */
export type StatePath<T = AppState, D extends number = 4> = [D] extends [never]
  ? never
  : {
      [K in keyof T & string]: NonNullable<T[K]> extends readonly unknown[]
        ? K
        : NonNullable<T[K]> extends object
          ? K | `${K}.${StatePath<NonNullable<T[K]>, Prev[D]>}`
          : K;
    }[keyof T & string];

/** Тип значення за шляхом. Проміжний `null` (немає сесії) дає `null` і на листку. */
export type StateAt<T, P extends string> = P extends `${infer K}.${infer R}`
  ? K extends keyof T
    ? StateAt<NonNullable<T[K]>, R> | (null extends T[K] ? null : never)
    : T extends Record<string, infer V>
      ? StateAt<V, R>
      : never
  : P extends keyof T
    ? T[P]
    : T extends Record<string, infer V>
      ? V
      : never;

/** Ключ мапи для значення: рядок як є, boolean → `'true' | 'false'`, null → `'null'`. Числа не мапляться. */
export type BindKey<V> = V extends string ? V : V extends boolean ? `${V}` : V extends null ? 'null' : never;

// ── Стани компонентів ──────────────────────────────────────────────────────────────────────────────────────────

/** Словники станів компонентів лібів (web `src/ui`, Mac `Umbra`). Як стан виглядає, вирішує компонент. */
export interface UiComponentStates {
  switch: 'on' | 'off' | 'pending' | 'disabled';
  status: 'ok' | 'warn' | 'error' | 'idle' | 'pending';
  nav: 'active' | 'inactive';
  /** Стану `hidden` немає: недоступне видно сірим. */
  button: 'ready' | 'pending' | 'disabled';
}
export type UiComponentKind = keyof UiComponentStates;

/** Прив'язка вузла до стейту: значення за `path` → стан компонента, невідоме → `fallback`. Лише дані. */
export interface UiBind<C extends UiComponentKind = UiComponentKind> {
  component: C;
  path: string;
  map: Partial<Record<string, UiComponentStates[C]>>;
  fallback: UiComponentStates[C];
}

/**
 * Число чи рядок за шляхом без мапи (гучність, назва мережі): компонент бере значення як є. У рядка чи пункту з
 * `control` значення йде в контрол (вибраний пункт select з дією); так само ключ `value` у `defineProps`.
 */
export interface UiValueBind {
  value: string;
}

/**
 * Прив'язка з перевіркою на сервері: шлях існує в AppState, мапа покриває КОЖНЕ значення за ним і містить лише
 * стани цього компонента. Нове значення в стейті → помилка компіляції в кожному вузлі, що на нього не реагує.
 */
export function defineBind<C extends UiComponentKind, P extends StatePath>(
  component: C,
  path: P,
  map: Record<BindKey<StateAt<AppState, P>>, UiComponentStates[C]>,
  fallback: UiComponentStates[C],
): UiBind<C> {
  return { component, path, map: map as UiBind<C>['map'], fallback };
}

export function defineValueBind<P extends StatePath>(path: P): UiValueBind {
  return { value: path };
}

/**
 * Значення вузла зі стейту як є: проп вузла → шлях (`until` таймера → `sessions.awake.until`). Шлях обірвався —
 * лишається статичне значення пропа з layout.
 */
export interface UiPropsBind {
  props: Record<string, string>;
}

export type UiNodeBind = UiBind | UiValueBind | UiPropsBind;

/** Пропи вузла `N`, які можна взяти зі стейту, з перевіркою шляху. */
export function defineProps<N extends object>(props: Partial<Record<keyof N & string, StatePath>>): UiPropsBind {
  return { props: props as Record<string, string> };
}

/**
 * Коли вузол видно: значення за `path` серед `when` або НЕ серед `unless` (ключі як у `bind`: рядок, `'true'` /
 * `'false'`, `'null'`). Лише дані, без виразів. Шляху немає (клієнт без стейту, стара гілка) — видно.
 */
/**
 * Спільне для сесії в стейті. Пауза (owner, 2026-12-04) знімає вплив сесії на Mac, але зберігає залишок часу й
 * налаштування: на паузі `until` / `sleepAt` — null, `remainingSeconds` — скільки лишилось.
 */
export type SessionStateOf<T> = T & {
  startedAt: string;
  /** Похідне від `pausedAt`, для `show` / `locked`. */
  phase: SessionPhase;
  pausedAt: string | null;
  /** Лише на паузі: залишок часу в секундах. */
  remainingSeconds: number | null;
};

export type SessionPhase = 'running' | 'paused';

export type UiShow = { path: string; when: string[] } | { path: string; unless: string[] };

/** Видно, коли значення за шляхом — один з `keys`. */
export function showWhen<P extends StatePath>(path: P, ...keys: BindKey<StateAt<AppState, P>>[]): UiShow {
  return { path, when: keys };
}

/** Видно, коли значення за шляхом — не один з `keys` (`showUnless('sessions.awake', 'null')` — сесія йде). */
export function showUnless<P extends StatePath>(path: P, ...keys: BindKey<StateAt<AppState, P>>[]): UiShow {
  return { path, unless: keys };
}

// ── Дріт ───────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Операція патча. `set` (без `op`) — значення за шляхом; масив цілком. Для масиву записів з `id` — операції над одним
 * записом: `item.set` (поля, `null` — прибрати поле), `item.add` (на позицію `index`, без неї — в кінець),
 * `item.remove`.
 */
export type StatePatchOp =
  | { op?: 'set'; path: string; value: unknown }
  | { op: 'item.set'; path: string; id: string; set: Record<string, unknown> }
  | { op: 'item.add'; path: string; item: StateItem; index?: number }
  | { op: 'item.remove'; path: string; id: string };

export type StateSetOp = Extract<StatePatchOp, { value: unknown }>;
export type StateItemOp = Exclude<StatePatchOp, StateSetOp>;

/** `set` за шляхом (поле `op` відсутнє або `set`). */
export function isSetOp(op: StatePatchOp): op is StateSetOp {
  return op.op === undefined || op.op === 'set';
}

/** Запис масиву в стейті, з яким працюють операції `item.*`. */
export type StateItem = { id: string } & Record<string, unknown>;

/** Масив записів, кожен з рядковим унікальним `id`: такий масив патчиться операціями `item.*`. */
export function isItemArray(value: unknown): value is StateItem[] {
  if (!Array.isArray(value)) return false;
  const ids = new Set<string>();
  for (const entry of value) {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return false;
    const id = (entry as { id?: unknown }).id;
    if (typeof id !== 'string' || ids.has(id)) return false;
    ids.add(id);
  }
  return true;
}

/** Злиття запису зі свіжими полями: `null` прибирає поле. */
export function mergeItem<T extends object>(item: T, fresh: Record<string, unknown> | undefined): T {
  if (!fresh) return item;
  const next = { ...item } as Record<string, unknown>;
  for (const [key, value] of Object.entries(fresh)) {
    if (FORBIDDEN_KEYS.has(key)) continue;
    if (value === null) delete next[key];
    else next[key] = value;
  }
  return next as T;
}

/** `rev` росте на 1. Клієнт, що побачив пропуск, просить `state.full`. */
export type StateMessage =
  | { type: 'state.full'; rev: number; state: AppState }
  | { type: 'state.patch'; rev: number; ops: StatePatchOp[] };

export type StateFull = Omit<Extract<StateMessage, { type: 'state.full' }>, 'type'>;
export type StatePatch = Omit<Extract<StateMessage, { type: 'state.patch' }>, 'type'>;

/**
 * Подія, яку сервер показує тостом у кожного клієнта (сесію перезапущено, зупинено). Текст і тип вирішує сервер,
 * клієнт лише малює його в своїй черзі тостів.
 */
export interface UiNotify {
  kind: 'info' | 'success' | 'warning' | 'error';
  title: string;
  detail?: string;
}

/** Рядок живого каналу локального Web UI (`GET /api/ui/live`, NDJSON): стейт, тости і «є новіша сторінка». */
export type LiveMessage =
  | StateMessage
  | { type: 'notify'; notify: UiNotify }
  | { type: 'layout.updated'; updated: import('./index').UiLayoutUpdated };

// ── Чисті функції для клієнтів і сервера ───────────────────────────────────────────────────────────────────────

/** Значення за шляхом; `undefined`, якщо шлях обривається. */
export function readStatePath(state: unknown, path: string): unknown {
  let node: unknown = state;
  for (const key of path.split('.')) {
    if (node === null || typeof node !== 'object' || !Object.hasOwn(node, key)) return undefined;
    node = (node as Record<string, unknown>)[key];
  }
  return node;
}

/** Як `readStatePath`, але null на шляху — значення null, а не обірваний шлях. */
function readShowPath(state: unknown, path: string): unknown {
  let node: unknown = state;
  for (const key of path.split('.')) {
    if (node === null) return null;
    if (typeof node !== 'object' || !Object.hasOwn(node, key)) return undefined;
    node = (node as Record<string, unknown>)[key];
  }
  return node;
}

/** Стан компонента для поточного стейту. */
export function resolveBind<C extends UiComponentKind>(state: unknown, bind: UiBind<C>): UiComponentStates[C] {
  const value = readStatePath(state, bind.path);
  const key = value === null ? 'null' : typeof value === 'string' || typeof value === 'boolean' ? String(value) : undefined;
  if (key === undefined || !Object.hasOwn(bind.map, key)) return bind.fallback;
  return bind.map[key] ?? bind.fallback;
}

/** Ключ значення для `show` / `bind`: `undefined` — шляху немає; `null` — значення не має ключа (обʼєкт, число). */
function stateKey(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return 'null';
  return typeof value === 'string' || typeof value === 'boolean' ? String(value) : null;
}

/**
 * Чи видно вузол за поточного стейту. Без `show` або без шляху в стейті — видно. Гілка на шляху — null (сесії немає:
 * `sessions.awake.phase` при `sessions.awake` = null) — значення null, ключ `'null'`: інакше вузли фази сесії було б
 * видно без сесії.
 */
export function isShown(state: unknown, show: UiShow | undefined): boolean {
  if (!show) return true;
  const key = stateKey(readShowPath(state, show.path));
  if (key === undefined) return true;
  return 'when' in show ? key !== null && show.when.includes(key) : key === null || !show.unless.includes(key);
}

/**
 * Пропи вузла з урахуванням `bind`: значення стейту лягають у пропи, стан компонента — у `value` / `disabled`
 * перемикача й кнопки. Без `bind` або без значення в стейті — пропи як є (статичні з layout). Не мутує.
 */
export function resolveNodeProps<T extends object>(props: T, state: unknown): T {
  if (state === undefined || state === null) return props;
  props = resolveSettingProps(props, state);
  props = resolveDictProps(props, state);
  const bind = (props as { bind?: UiNodeBind }).bind;
  if (!bind) return props;
  if ('props' in bind || 'value' in bind) {
    const entries = 'props' in bind ? Object.entries(bind.props) : [['value', bind.value] as const];
    let next: T = props;
    for (const [prop, path] of entries) {
      if (FORBIDDEN_KEYS.has(prop)) continue;
      const value = readStatePath(state, path);
      if (value === undefined) continue;
      // Рядок чи пункт з контролом: `value` — у контрол (select з дією), як стан перемикача нижче.
      next = prop === 'value' && hasControl(next) ? { ...next, control: { ...next.control, value } } : { ...next, [prop]: value };
    }
    return next;
  }
  if (readStatePath(state, bind.path) === undefined) return props;
  const component = resolveBind(state, bind);
  const node = props as Record<string, unknown>;
  if (bind.component === 'switch') {
    if (component === 'pending') return props;
    const patch = component === 'disabled' ? { disabled: true } : { value: component === 'on' };
    // Перемикач рядка — у `control`, вузол `switch` — сам.
    if (node.type === 'row' && node.control && typeof node.control === 'object') {
      return { ...props, control: { ...(node.control as object), ...patch } };
    }
    return { ...props, ...patch };
  }
  if (bind.component === 'button' && component === 'disabled') return { ...props, disabled: true };
  return props;
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

function dictEntry<V>(dicts: unknown, kind: 'options' | 'actions', id: string | undefined): V[] | undefined {
  if (!id || FORBIDDEN_KEYS.has(id) || typeof dicts !== 'object' || dicts === null) return undefined;
  const table = (dicts as Record<string, unknown>)[kind];
  if (typeof table !== 'object' || table === null || !Object.hasOwn(table, id)) return undefined;
  const entry = (table as Record<string, unknown>)[id];
  return Array.isArray(entry) ? (entry as V[]) : undefined;
}

/** `{ключ}` у шляху → значення з `params` вузла. */
function fillPath(path: string, params: UiDictRef['params']): string {
  return params ? path.replace(/\{(\w+)\}/g, (all, key: string) => (Object.hasOwn(params, key) ? String(params[key]) : all)) : path;
}

/** Дії довідника з параметрами вузла: параметри вузла поверх параметрів дії. */
function withParams(items: UiMenuItem[], params: UiDictRef['params']): UiMenuItem[] {
  if (!params) return items;
  return items.map((item) => ({ ...item, action: { ...item.action, params: { ...item.action.params, ...params } } }));
}

/** Поля форм дій зі `bind`: значення зі стейту (поточна назва), розмітка його не несе. */
function resolveFormValues(items: UiMenuItem[], state: unknown, params?: UiDictRef['params']): UiMenuItem[] {
  return items.map((item) => {
    if (!item.form?.fields.some((field) => field.bind)) return item;
    const fields = item.form.fields.map((field) => {
      if (!field.bind) return field;
      const value = readStatePath(state, fillPath(field.bind, params));
      return typeof value === 'string' ? { ...field, value } : field;
    });
    return { ...item, form: { ...item.form, fields } };
  });
}

/**
 * Варіанти й дії з довідників (`dict`): варіанти — у контрол рядка чи пункту або в сам select, дії — у `actions`,
 * лише ті, чиї ID у списку `available`. Довідника чи списку в стейті немає — запасні значення з розмітки.
 */
function resolveDictProps<T extends object>(props: T, state: unknown): T {
  const node = props as { type?: unknown; dict?: UiDictRef; actions?: UiMenuItem[]; control?: object };
  const ref = node.dict;
  let next = props;
  if (ref) {
    const dicts = (state as { dicts?: unknown }).dicts;
    const options = dictEntry<UiOption>(dicts, 'options', ref.options);
    if (options) {
      next = hasControl(next) ? { ...next, control: { ...next.control, options } } : node.type === 'select' ? { ...next, options } : next;
    }
    const all = dictEntry<UiMenuItem>(dicts, 'actions', ref.actions);
    if (all) {
      const available = ref.available ? readStatePath(state, ref.available) : undefined;
      const ids = Array.isArray(available) ? new Set(available) : null;
      next = { ...next, actions: withParams(ids ? all.filter((item) => ids.has(item.id)) : all, ref.params) };
    }
  }
  const actions = (next as { actions?: unknown }).actions;
  return Array.isArray(actions) ? { ...next, actions: resolveFormValues(actions as UiMenuItem[], state, ref?.params) } : next;
}

function hasControl<T extends object>(props: T): props is T & { control: object } {
  const node = props as { type?: unknown; control?: unknown };
  return (node.type === 'row' || node.type === 'item') && typeof node.control === 'object' && node.control !== null;
}

/** Що пише контрол налаштування: модуль, ключ, сесія, поточне джерело живлення. */
export interface SettingRef {
  module: string;
  key: string;
  target?: 'session';
  power?: 'current';
}

/**
 * Де в стейті значення налаштування, яке контрол пише (owner, 2026-12-05): контрол читає звідти ж, куди пише, тож
 * значення в layout немає і `bind` на нього не потрібен. Для сесії там `{ value, hint }`.
 */
export function settingStatePath(ref: SettingRef): string {
  if (ref.target !== 'session') return `modules.${ref.module}.${ref.key}`;
  return `${ref.power === 'current' ? 'sessionSettingsNow' : 'sessionSettings'}.${ref.module}.${ref.key}`;
}

/** Значення (і для сесії — підпис) налаштування зі стейту; undefined — у стейті ще немає. */
export function readSetting(state: unknown, ref: SettingRef): { value: unknown; hint?: string } | undefined {
  // Ключ — один рядок у гілці модуля, навіть з крапкою (`close.wait`): гілку читаємо шляхом, ключ — як є.
  const branch = ref.target !== 'session' ? 'modules' : ref.power === 'current' ? 'sessionSettingsNow' : 'sessionSettings';
  const values = readStatePath(state, `${branch}.${ref.module}`);
  const found = values !== null && typeof values === 'object' && Object.hasOwn(values, ref.key) ? (values as Record<string, unknown>)[ref.key] : undefined;
  if (found === undefined || found === null) return undefined;
  if (ref.target !== 'session') return { value: found };
  const { value, hint } = found as { value?: unknown; hint?: unknown };
  return value === undefined ? undefined : { value, hint: typeof hint === 'string' ? hint : undefined };
}

/** Значення налаштувань у пропи: вузол `switch` / `select` / `input`, `control` рядка чи елемента з `setting`, `tabs` з `setting`. */
function resolveSettingProps<T extends object>(props: T, state: unknown): T {
  const node = props as Record<string, unknown>;
  if ((node.type === 'switch' || node.type === 'select' || node.type === 'input') && typeof node.module === 'string' && typeof node.key === 'string') {
    const found = readSetting(state, node as unknown as SettingRef);
    if (!found) return props;
    return { ...props, value: node.type === 'select' ? String(found.value) : found.value, ...(found.hint ? { hint: found.hint } : {}) };
  }
  const control = node.control as { type?: string; setting?: SettingRef } | undefined;
  // `control` є і в рядка, і в елемента списку; підпис сесії — лише в рядка (у елемента немає `hint`).
  if ((node.type === 'row' || node.type === 'item') && control?.setting) {
    const found = readSetting(state, control.setting);
    if (!found) return props;
    const value = control.type === 'select' ? String(found.value) : found.value;
    return { ...props, control: { ...control, value }, ...(found.hint && node.type === 'row' ? { hint: found.hint } : {}) };
  }
  const setting = node.setting as SettingRef | undefined;
  if (node.type === 'tabs' && setting) {
    const found = readSetting(state, setting);
    return found ? { ...props, value: String(found.value) } : props;
  }
  return props;
}

/** Новий стейт з патчем (без мутацій). Відсутні проміжні вузли створюються; заборонені ключі — помилка. */
export function applyStatePatch<T>(state: T, ops: readonly StatePatchOp[]): T {
  let next = state as unknown;
  for (const op of ops) {
    const keys = op.path.split('.');
    if (isSetOp(op)) next = setPath(next, keys, op.value);
    else next = setPath(next, keys, applyItemOp(readStatePath(next, op.path), op));
  }
  return next as T;
}

/** Операція `item.*` над масивом записів; не масив — порожній масив. */
export function applyItemOp(list: unknown, op: StateItemOp): StateItem[] {
  const items = Array.isArray(list) ? (list as StateItem[]) : [];
  switch (op.op) {
    case 'item.set':
      return items.map((item) => (item.id === op.id ? mergeItem(item, op.set) : item));
    case 'item.remove':
      return items.filter((item) => item.id !== op.id);
    case 'item.add': {
      const rest = items.filter((item) => item.id !== op.item.id);
      const at = op.index === undefined ? rest.length : Math.max(0, Math.min(op.index, rest.length));
      return [...rest.slice(0, at), op.item, ...rest.slice(at)];
    }
  }
}

function setPath(node: unknown, keys: string[], value: unknown): unknown {
  const [key, ...rest] = keys;
  if (key === undefined) return value;
  if (FORBIDDEN_KEYS.has(key)) throw new Error(`state patch: forbidden key "${key}"`);
  const base = node !== null && typeof node === 'object' && !Array.isArray(node) ? (node as Record<string, unknown>) : {};
  return { ...base, [key]: setPath(Object.hasOwn(base, key) ? base[key] : undefined, rest, value) };
}

/**
 * Кінець плану сесії (мс) від `now`: `seconds` — через стільки; `clock` — найближче «HH:MM» за годинником клієнта,
 * щонайменше за хвилину (інакше — завтра). Тривалість плану — `end - now`, округлена до хвилини.
 */
export function sessionPlanEnd(plan: SessionPlan, now: number): number {
  if ('seconds' in plan) return now + plan.seconds * 1000;
  const [hours, minutes] = plan.clock.split(':').map(Number);
  const end = new Date(now);
  end.setHours(hours, minutes, 0, 0);
  if (end.getTime() - now < 60_000) end.setDate(end.getDate() + 1);
  return end.getTime();
}
