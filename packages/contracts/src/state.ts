// Спільний стан MaControl (скіл `sdui` «State, bind, show»; MaControl — docs/sdui.md). Сервер — єдиний власник: збирає AppState, шле його
// клієнтам повністю при підключенні й далі патчами з `rev`. Клієнти тримають копію і рахують стан кожного
// компонента з його `bind`, тож layout сторінок більше не несе значень і не перезбирається на кожну зміну.
import type { AppState } from './app-state';
import type { ServerInfo } from './index';
import type { PowerVariant, SettingPowerRef } from './modules';
import type { UiAction, UiMenuItem, UiOption } from './ui';

/** Стан процесу сервера в AppState: без вебу й лічильників (вони для сторінок і графіків). */
export type ServerProcessState = Pick<ServerInfo, 'pid' | 'node' | 'stage' | 'startedAt' | 'usage' | 'ports'>;

/** Дозвіл macOS (TCC), який видає система воркеру. `requesting` — вікно macOS зараз відкрите. */
export type GrantState = 'granted' | 'denied' | 'notDetermined' | 'restricted' | 'requesting';

/** Правило sudoers із фіксованою командою: є або немає. */
export type SudoersState = 'granted' | 'missing';

/** Дерево закритих сповіщень: сегменти ID до листка `true`. */
export interface NoticesDismissed {
  [segment: string]: true | NoticesDismissed;
}

/** Модуль дії «закрити одноразове сповіщення»: її обробляє сам сервер, не модуль сторінки. */
export const NOTICES_MODULE = 'notices';

/** `UiNotice.dismiss` для одноразового сповіщення. */
export function noticeDismissAction(once: string): UiAction {
  return { module: NOTICES_MODULE, name: 'dismiss', params: { id: once } };
}

/** Чи закрите одноразове сповіщення в цьому стейті. Без `once` — ні. */
export function isNoticeDismissed(state: unknown, once: string | undefined): boolean {
  return !!once && readShowPath(state, `notices.dismissed.${once}`) === true;
}

/**
 * Посилання вузла на довідники: `options` — ID довідника варіантів (у контрол рядка чи сам select) у вигляді
 * `<модуль>.<ключ>` (дані — `<модуль>.options.<ключ>`), `actions` — так само для дій (`<модуль>.actions.<ключ>`), `available` — шлях у AppState до масиву ID дій, доступних зараз (немає — усі дії довідника).
 */
export interface UiDictRef {
  options?: string;
  actions?: string;
  available?: string;
  /**
   * Параметри дій саме цього вузла (`{ id: 7 }`): довідник один на всі мережі, тож дія бере їх звідси. Вони ж
   * підставляються в `{ключ}` шляху `bind` поля форми (`traffic.view.networks.{id}.own`).
   */
  params?: Record<string, string | number>;
}

/**
 * Що запустить «Старт» без сесії (`<module>.view.plan`): тривалість (`seconds`) або час кінця (`clock`, HH:MM). Таймер
 * клієнта сам рахує з годинника кінець або залишок, тож сторінка не міняється щохвилини.
 */
export type SessionPlan = { seconds: number } | { clock: string };

/** Яку картку сесії показати (`<module>.view.card`): Mac офлайн, без сесії, сесія йде або на паузі. */
export type SessionCardState = 'offline' | 'idle' | 'session';

/**
 * Чи можна натиснути «Старт» (`<module>.view.start`): `enabled`; `disabled` — Mac офлайн або бракує дозволу (причина
 * в `<module>.view.blocked`); `none` — сесія йде, кнопки «Старт» немає.
 */
export type SessionStartState = 'enabled' | 'disabled' | 'none';

// ── Шляхи ──────────────────────────────────────────────────────────────────────────────────────────────────────

type Prev = [never, 0, 1, 2, 3, 4, 5, 6];

/** Усі шляхи до листків і проміжних вузлів `T` через крапку: `mac.online`, `awake.session.phase`. */
export type StatePath<T = AppState, D extends number = 7> = T extends unknown ? StatePathOf<T, D> : never;

type StatePathOf<T, D extends number> = [D] extends [never]
  ? never
  : {
      [K in keyof T & string]: NonNullable<T[K]> extends readonly unknown[]
        ? K
        : NonNullable<T[K]> extends object
          ? K | `${K}.${StatePathOf<NonNullable<T[K]>, Prev[D]>}`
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
export type BindKey<V> = unknown extends V ? string : V extends string ? V : V extends boolean ? `${V}` : V extends null ? 'null' : never;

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
 * Значення вузла зі стейту як є: проп вузла → шлях (`until` таймера → `awake.session.until`). Шлях обірвався —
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

/** Видно, коли значення за шляхом — не один з `keys` (`showUnless('awake.session', 'null')` — сесія йде). */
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

/**
 * `rev` росте на 1. Клієнт, що побачив пропуск, просить `state.full`. `serverTime` — годинник сервера (unix ms) у
 * мить відправки: клієнт рахує з нього зсув свого годинника (`ServerClock`). Лише в живих каналах; копія стейту в
 * сховищі (Vercel) його не має, бо там час застарілий.
 */
export type StateMessage =
  | { type: 'state.full'; rev: number; state: AppState; serverTime?: number }
  | { type: 'state.patch'; rev: number; ops: StatePatchOp[]; serverTime?: number };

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
  | { type: 'layout.updated'; updated: import('./index').UiLayoutUpdated }
  /** Джерело даних змінилось: лише підписнику цього джерела (`POST /api/ui/live/watch`). */
  | { type: 'data.stale'; stale: import('./data').UiDataStale }
  /** Пульс каналу замість порожнього рядка: лише годинник сервера, коли стейт довго не змінюється. */
  | { type: 'clock'; serverTime: number };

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
 * `awake.session.phase` при `awake.session` = null) — значення null, ключ `'null'`: інакше вузли фази сесії було б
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
  props = resolveGearForms(props, state);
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

/**
 * Список за ID довідника `<модуль>.<ключ>`: `<модуль>.options.<ключ>` (варіанти) чи `<модуль>.actions.<ключ>` (дії).
 * Немає в стейті — `undefined`, вузол лишає запасні значення з layout.
 */
function dictEntry<V>(state: unknown, kind: 'options' | 'actions', id: string | undefined): V[] | undefined {
  if (!id) return undefined;
  const dot = id.indexOf('.');
  if (dot <= 0 || dot === id.length - 1) return undefined;
  const entry = readStatePath(state, `${settingModuleBranch(id.slice(0, dot))}.${kind}.${id.slice(dot + 1)}`);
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

/** Шестірня рядка (`gear`) і шестірні `picker` (`actions`): значення полів їхніх форм зі стейту. */
function resolveGearForms<T extends object>(props: T, state: unknown): T {
  const node = props as { gear?: UiMenuItem; actions?: unknown; type?: unknown };
  let next: T = props;
  if (node.gear?.form) next = { ...next, gear: resolveFormValues([node.gear], state)[0] };
  if (node.type === 'picker' && node.actions && typeof node.actions === 'object' && !Array.isArray(node.actions)) {
    const table = node.actions as Record<string, UiMenuItem>;
    next = { ...next, actions: Object.fromEntries(Object.entries(table).map(([key, item]) => [key, resolveFormValues([item], state)[0] ?? item])) };
  }
  return next;
}

/** Поля форм дій зі `bind`: значення зі стейту (поточна назва), розмітка його не несе. */
function resolveFormValues(items: UiMenuItem[], state: unknown, params?: UiDictRef['params']): UiMenuItem[] {
  return items.map((item) => {
    if (!item.form?.fields.some((field) => field.bind) && !item.form?.subtitleBind) return item;
    const subtitle = item.form.subtitleBind ? readStatePath(state, fillPath(item.form.subtitleBind, params)) : undefined;
    const fields = item.form.fields.map((field) => {
      if (!field.bind) return field;
      const value = readStatePath(state, fillPath(field.bind, params));
      return typeof value === 'string' || typeof value === 'number' ? { ...field, value: String(value) } : field;
    });
    return { ...item, form: { ...item.form, fields, ...(typeof subtitle === 'string' ? { subtitle } : {}) } };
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
    const options = dictEntry<UiOption>(state, 'options', ref.options);
    if (options) {
      next = hasControl(next) ? { ...next, control: { ...next.control, options } } : node.type === 'select' ? { ...next, options } : next;
    }
    const all = dictEntry<UiMenuItem>(state, 'actions', ref.actions);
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

/** Що пише контрол налаштування: модуль, ключ-шлях через крапку, сесія, варіант за джерелом живлення. */
export interface SettingRef {
  module: string;
  /** Шлях через крапку (`display.off`, `events.ending.awake`). */
  key: string;
  target?: 'session';
  power?: SettingPowerRef;
}

/** Ідентифікатор модуля в діях може відрізнятися від його гілки стану. */
function settingModuleBranch(module: string): string {
  return module === 'system' ? 'mac' : module;
}

/** Поточне джерело живлення зі стейту (`mac.power.source`); невідоме — `ac`. */
export function currentPower(state: unknown): PowerVariant {
  return readStatePath(state, 'mac.power.source') === 'battery' ? 'battery' : 'ac';
}

/**
 * Де в стейті значення налаштування, яке контрол пише (owner, 2026-12-05): контрол читає звідти ж, куди пише, тож
 * значення в layout немає і `bind` на нього не потрібен. Для сесії — `<m>.session.settings.<key>` (читання, коли сесії
 * немає, іде в `<m>.draft.settings.<key>`: див. `readSetting`). Варіант за живленням — останній сегмент (`.ac`).
 * `current` береться з `mac.power.source` стейту `state`, без стейту — `ac`.
 */
export function settingStatePath(ref: SettingRef, state?: unknown): string {
  if (isDraftKey(ref)) return `${settingModuleBranch(ref.module)}.${ref.key}${settingPowerSuffix(ref, state)}`;
  const branch = ref.target === 'session' ? 'session.settings' : 'settings';
  return `${settingModuleBranch(ref.module)}.${branch}.${ref.key}${settingPowerSuffix(ref, state)}`;
}

/** Ключ поля чернетки наступної сесії (`draft.mode`): у стейті це `<m>.draft.<rest>`, не `<m>.settings.draft.<rest>`. */
function isDraftKey(ref: SettingRef): boolean {
  return ref.key.startsWith('draft.');
}

function settingPowerSuffix(ref: SettingRef, state: unknown): string {
  if (!ref.power) return '';
  return `.${ref.power === 'current' ? currentPower(state) : ref.power}`;
}

/** Лист з дітьми (`{ on, lead }`): значенням перемикача є `on`. */
function leafValue(found: unknown): unknown {
  return found !== null && typeof found === 'object' && !Array.isArray(found) && Object.hasOwn(found, 'on') ? (found as { on: unknown }).on : found;
}

/**
 * Значення (і для сесії — підпис) налаштування зі стейту; undefined — у стейті ще немає. `null` — це значення
 * («як у системі»), не «немає». Сесія: `<m>.session.settings`, а коли сесії немає — `<m>.draft.settings`.
 */
export function readSetting(state: unknown, ref: SettingRef): { value: unknown; hint?: string } | undefined {
  const key = `${ref.key}${settingPowerSuffix(ref, state)}`;
  if (isDraftKey(ref)) {
    const found = readStatePath(state, `${settingModuleBranch(ref.module)}.${key}`);
    return found === undefined ? undefined : { value: leafValue(found) };
  }
  if (ref.target !== 'session') {
    const found = readStatePath(state, `${settingModuleBranch(ref.module)}.settings.${key}`);
    return found === undefined ? undefined : { value: leafValue(found) };
  }
  let found = readStatePath(state, `${settingModuleBranch(ref.module)}.session.settings.${key}`);
  if (found === undefined) found = readStatePath(state, `${settingModuleBranch(ref.module)}.draft.settings.${key}`);
  if (found === undefined) return undefined;
  const hint = readStatePath(state, `${settingModuleBranch(ref.module)}.view.settings.${ref.key}.hint`);
  return { value: leafValue(found), hint: typeof hint === 'string' ? hint : undefined };
}

/** Значення `null`-варіанта select на дроті: як у `BindKey`. */
export const NULL_OPTION_VALUE = 'null';

/** Значення вибору на дроті: `null` — `'null'` (як у `BindKey`), решта — рядком. */
function selectWire(value: unknown): string {
  return value === null ? NULL_OPTION_VALUE : String(value);
}

/** Значення налаштувань у пропи: вузол `switch` / `select` / `input`, `control` рядка чи елемента з `setting`, `tabs` з `setting`. */
function resolveSettingProps<T extends object>(props: T, state: unknown): T {
  const node = props as Record<string, unknown>;
  if ((node.type === 'switch' || node.type === 'select' || node.type === 'input') && typeof node.module === 'string' && typeof node.key === 'string') {
    const found = readSetting(state, node as unknown as SettingRef);
    if (!found) return props;
    return { ...props, value: node.type === 'select' ? selectWire(found.value) : found.value, ...(found.hint ? { hint: found.hint } : {}) };
  }
  const control = node.control as { type?: string; setting?: SettingRef } | undefined;
  // `control` є і в рядка, і в елемента списку; підпис сесії — лише в рядка (у елемента немає `hint`).
  if ((node.type === 'row' || node.type === 'item') && control?.setting) {
    const found = readSetting(state, control.setting);
    if (!found) return props;
    const value = control.type === 'select' ? selectWire(found.value) : found.value;
    return { ...props, control: { ...control, value }, ...(found.hint && node.type === 'row' ? { hint: found.hint } : {}) };
  }
  const setting = node.setting as SettingRef | undefined;
  if (node.type === 'tabs' && setting) {
    const found = readSetting(state, setting);
    return found ? { ...props, value: selectWire(found.value) } : props;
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

// ── Годинник сервера ───────────────────────────────────────────────────────────────────────────────────────────

/** Зсув, менший за цей, не показується: секунда-дві — це затримка мережі, а не годинник. */
export const CLOCK_SKEW_NOTE_MS = 5_000;
/** Згладжування зсуву: нова проба важить стільки. */
const CLOCK_SMOOTHING = 0.25;
/** Проба, що відходить далі за це, — годинник переставили: зсув береться з неї одразу. */
const CLOCK_RESET_MS = 60_000;

/**
 * Згладжений зсув годинника клієнта: `serverTime − localNow` (мс). Таймери рахують від `Date.now() + offset`, тож
 * пристрій, чий годинник відстає чи поспішає, показує той самий залишок, що й сервер. Затримка доставки робить
 * пробу трохи меншою за справжню різницю; згладжування гасить її розкид.
 */
export function nextClockOffset(previous: number | null, serverTime: number, localNow: number): number {
  const sample = serverTime - localNow;
  if (previous === null || Math.abs(sample - previous) > CLOCK_RESET_MS) return sample;
  return previous + (sample - previous) * CLOCK_SMOOTHING;
}

/** Тихий рядок під таймером, коли годинник пристрою помітно відходить; інакше `null`. Mac-аппка має дзеркало. */
export function clockSkewNote(offset: number | null): string | null {
  if (offset === null || Math.abs(offset) < CLOCK_SKEW_NOTE_MS) return null;
  const seconds = Math.round(Math.abs(offset) / 1000);
  const span = seconds >= 120 ? `${Math.round(seconds / 60)} хв` : `${seconds} с`;
  return `Годинник цього пристрою ${offset > 0 ? 'відстає' : 'поспішає'} на ${span} — таймер виправлено`;
}
