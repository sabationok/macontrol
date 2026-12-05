// TODO(cleanup): прибрати разом з усією папкою `mocks/` і перемикачем прев'ю на логіні, коли нові екрани прийдуть із сервера.
import { applyStatePatch, readStatePath, settingStatePath } from '@macontrol/contracts';
import type { AppState, LiveMessage, SettingRef, StatePatchOp, UiAction, UiEvent, UiNode, UiNodeProps, UiNodeRow, UiPage, UiPageInfo, UiPageLayout, UiSettingChange, UiShell } from '@macontrol/contracts';
import type { Tagged } from '@/live/pairing/agent-api';
import type { UiSource } from '@/live/sources';
import type { MockModule } from './mock-module';
import { awakeMock } from './modules/awake.mock';
import { keepersMock } from './modules/keepers.mock';
import { sleeperMock } from './modules/sleeper.mock';
import { trafficMock } from './modules/traffic.mock';
import { memoryMock } from './modules/memory.mock';
import { normalizeMockPage, pageInfo } from './normalize-mock-page';
import { patchedPageIds, patchLayout } from './patch-page';

/** Модулі з мок-сторінками. Новий екран без сервера — ще одна фабрика тут. */
const MOCK_MODULES: MockModule[] = [awakeMock, sleeperMock, keepersMock, trafficMock, memoryMock];
// Модуль, якого сервер не віддає, додається лише разом із власними сторінками: самі доповнення його не створюють.

const MOCK_TAG = 'mock';
/** Тег сторінки в прев'ю: тег сервера (або `mock`) + версія локальних змін, щоб після зміни сторінку перечитали. */
const TAG_SEPARATOR = '#';

const PREVIEW_NOTICE: UiNode = {
  id: 'mock-preview-notice',
  type: 'notice',
  variant: 'info',
  icon: { symbol: 'info.circle', tone: 'orange' },
  title: "Прев'ю: мок-дані",
  text: 'Сервер ще не віддає цю сторінку: дані тестові. Перемикачі й вибір міняються лише тут, дії не надсилаються.',
};

function mockPages(): UiPage[] {
  const now = new Date();
  return MOCK_MODULES.flatMap((m) => m.pages?.(now) ?? []);
}

const PATCHES = MOCK_MODULES.flatMap((m) => m.patches ?? []);
const PATCHED = patchedPageIds(PATCHES);
const PREVIEW_STATUS = { label: "прев'ю", tone: 'orange' } as const;

/** Індекс, коли сервер ще нічого не опублікував: прев'ю тоді показує самі мок-модулі. */
const EMPTY_SHELL: UiShell = { rev: MOCK_TAG, app: { title: 'MaControl' }, modules: [], pages: [] };

/** Індекс сервера + мок-сторінки: та сама id — заміна на місці, нова — після сторінок свого модуля. */
function mergeShell(shell: UiShell): UiShell {
  const modules = [...shell.modules];
  for (const mock of MOCK_MODULES) {
    if (mock.pages && !modules.some((m) => m.id === mock.moduleId)) modules.push(mock.module);
  }
  // Серверна сторінка з доповненнями лишається на місці, лише з позначкою в меню.
  const pages: UiPageInfo[] = shell.pages.map((p) => (PATCHED.has(p.id) ? { ...p, status: PREVIEW_STATUS } : p));
  for (const page of mockPages()) {
    const info: UiPageInfo = { ...pageInfo(page), status: PREVIEW_STATUS };
    const same = pages.findIndex((p) => p.id === page.id);
    if (same >= 0) {
      pages[same] = info;
      continue;
    }
    const lastOfModule = pages.map((p) => p.module).lastIndexOf(page.module);
    pages.splice(lastOfModule >= 0 ? lastOfModule + 1 : pages.length, 0, info);
  }
  return { ...shell, modules, pages };
}

/** Дія, яку інтерцептор прев'ю не пустив на сервер. `handled` — обробник прев'ю вже показав повідомлення. */
export class PreviewActionError extends Error {
  readonly code = 'PREVIEW_FORBIDDEN';
  handled = false;
  constructor(readonly event: UiEvent) {
    super("У режимі прев'ю ця дія заборонена");
    this.name = 'PreviewActionError';
  }
}

type PreviewActionHandler = (error: PreviewActionError) => void;

let onPreviewAction: PreviewActionHandler | null = null;

/** Один обробник заборонених дій на всю аппку; ставить головний лейаут (`PreviewActionHost`). Повертає зняття. */
export function setPreviewActionHandler(handler: PreviewActionHandler): () => void {
  onPreviewAction = handler;
  return () => {
    if (onPreviewAction === handler) onPreviewAction = null;
  };
}

type Value = string | number | boolean;

/** Адреса значення налаштування в стейті; у сесії — поле `value` запису `{ value, hint }`. */
function settingValuePath(ref: SettingRef): string {
  const base = settingStatePath(ref);
  return ref.target === 'session' ? `${base}.value` : base;
}

/** Вузол налаштування зі значенням у пропах (так пишуть мок-фабрики): адреса, значення і вузол без нього. */
function takeSettingValue(node: UiNodeProps): { path: string; value: Value; node: UiNodeProps } | null {
  const props = node as Record<string, unknown>;
  if ((props.type === 'switch' || props.type === 'select' || props.type === 'input') && typeof props.module === 'string' && typeof props.key === 'string' && isValue(props.value)) {
    const { value, ...rest } = props;
    return { path: settingValuePath(props as unknown as SettingRef), value, node: rest as unknown as UiNodeProps };
  }
  if ('control' in node && node.control && (node.control.type === 'switch' || node.control.type === 'select') && node.control.setting && isValue(node.control.value)) {
    const { value, ...control } = node.control;
    return { path: settingValuePath(node.control.setting), value, node: { ...node, control } as UiNodeProps };
  }
  return null;
}

function isValue(value: unknown): value is Value {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

/** Дія без `params.value`: так одна дія впізнається і для «увімк.», і для вибору з будь-яким значенням. */
function actionKey(action: UiAction): string {
  const { value: _value, ...params } = action.params ?? {};
  const sorted = Object.keys(params).sort().map((k) => [k, params[k]]);
  return `${action.module}|${action.name}|${JSON.stringify(sorted)}`;
}

/**
 * Локальний стан прев'ю замість сервера. Налаштування — як у сервера, у стейті: значення лягає за адресою, звідки
 * контрол його читає (`settingStatePath`), і йде клієнту патчем; сторінка не перечитується. Контролки на дії (id
 * рядка) не мають адреси в стейті, тож їх значення кладеться в сторінку, яку перечитують після події.
 */
class PreviewStore {
  version = 0;
  /** Шлях стейту → значення налаштування, змінене в прев'ю: накладається на кожен стейт і патч сервера. */
  private readonly _overlay = new Map<string, Value>();
  /**
   * Початкові значення мок-налаштувань: мок-сторінка — «сервер» прев'ю, тож її значення йдуть у стейт, а не
   * лишаються в сторінці. Лягають лише туди, де сервер нічого не має.
   */
  private readonly _seeds = new Map<string, Value>();
  private readonly _controls = new Map<string, Value>();
  /** Останній стейт сервера: без Mac прев'ю показує його (або порожній) зі своїми значеннями зверху. */
  private _server: AppState | null = null;
  private _emit: ((ops: StatePatchOp[]) => void) | null = null;
  /** Останні віддані сторінки без змін: у них шукаємо контролку, що надіслала дію. */
  private readonly _served = new Map<string, UiPageLayout>();

  serve(layout: UiPageLayout): UiPageLayout {
    const seeded = this._seed(layout);
    this._served.set(seeded.id, seeded);
    return this._apply(seeded);
  }

  /** Зміна налаштування: значення за його адресою в стейті (у сесії — поле `value` запису `{ value, hint }`). */
  setting(change: UiSettingChange): void {
    const path = settingValuePath(change);
    this._overlay.set(path, change.value);
    this._emit?.([{ path, value: change.value }]);
  }

  /**
   * Живий канал для клієнта: стейт сервера з накладеними значеннями прев'ю, свій `rev` (локальна зміна — ще один
   * патч між патчами сервера; пропуск `rev` сервера закриває канал). Без сервера (Mac офлайн, немає каналу) —
   * власний повний стейт, щоб налаштування в прев'ю працювали й так.
   */
  live(inner: UiSource['live']): NonNullable<UiSource['live']> {
    return async (onMessage, signal) => {
      let serverRev = 0;
      let rev = 0;
      let full = false;
      const emitFull = (): boolean => {
        full = true;
        return onMessage({ type: 'state.full', rev: ++rev, state: this._compose(this._server ?? ({} as AppState)) });
      };
      // Після обриву `_emit` лишається: перемикач у прев'ю при офлайн-Mac однаково дає патч у той самий стор.
      this._emit = (ops) => void (rev > 0 && onMessage({ type: 'state.patch', rev: ++rev, ops }));
      if (!inner) {
        emitFull();
        return new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve(), { once: true }));
      }
      try {
        await inner((message: LiveMessage) => {
          if (message.type === 'state.full') {
            serverRev = message.rev;
            this._server = message.state;
            return emitFull();
          }
          if (message.type === 'state.patch') {
            if (message.rev !== serverRev + 1) return false;
            serverRev = message.rev;
            if (this._server) this._server = applyStatePatch(this._server, message.ops);
            // Сервер переписав гілку зі значенням прев'ю: значення прев'ю знову зверху.
            const hit = this._ops(this._overlay).filter(({ path }) => message.ops.some((op) => path === op.path || path.startsWith(`${op.path}.`)));
            return onMessage({ ...message, rev: ++rev, ops: [...message.ops, ...hit] });
          }
          return onMessage(message);
        }, signal);
      } finally {
        if (!full && !signal.aborted) emitFull();
      }
    };
  }

  /** Стейт сервера + початкові значення моків, де сервер нічого не має, + зміни прев'ю. */
  private _compose(server: AppState): AppState {
    const seeds = this._ops(this._seeds).filter(({ path }) => readStatePath(server, path) === undefined);
    return applyStatePatch(server, [...seeds, ...this._ops(this._overlay)]);
  }

  private _ops(map: Map<string, Value>): StatePatchOp[] {
    return [...map].map(([path, value]) => ({ path, value }));
  }

  /** Значення налаштувань зі сторінки — у стейт (`_seeds`), сторінка йде без них. Новий початковий — ще й патчем. */
  private _seed(layout: UiPageLayout): UiPageLayout {
    const added: StatePatchOp[] = [];
    let nodes: Record<string, UiNodeRow> | null = null;
    for (const [id, row] of Object.entries(layout.nodes)) {
      const found = takeSettingValue(row.node);
      if (!found) continue;
      nodes ??= { ...layout.nodes };
      nodes[id] = { ...row, node: found.node };
      if (this._seeds.has(found.path)) continue;
      this._seeds.set(found.path, found.value);
      if (!this._overlay.has(found.path) && readStatePath(this._server, found.path) === undefined) added.push({ path: found.path, value: found.value });
    }
    if (added.length > 0) this._emit?.(added);
    return nodes ? { ...layout, nodes } : layout;
  }

  /** Перемикач чи вибір, що шле дію: значення стає локальним. Інша дія (кнопка, меню) — `false`. */
  control(action: UiAction): boolean {
    const key = actionKey(action);
    for (const layout of this._served.values()) {
      for (const row of Object.values(layout.nodes)) {
        const control = 'control' in row.node ? row.node.control : undefined;
        if (control?.type === 'switch' && !control.setting) {
          const on = control.on && actionKey(control.on) === key;
          const off = control.off && actionKey(control.off) === key;
          if (on || off) return this._setControl(row.id, Boolean(on));
        }
        if (control?.type === 'select' && !control.setting && control.action && actionKey(control.action) === key && action.params?.value !== undefined) {
          return this._setControl(row.id, action.params.value);
        }
      }
    }
    return false;
  }

  private _setControl(rowId: string, value: Value): true {
    this._controls.set(rowId, value);
    this.version++;
    return true;
  }

  private _apply(layout: UiPageLayout): UiPageLayout {
    if (this._controls.size === 0) return layout;
    const nodes: Record<string, UiNodeRow> = {};
    for (const [id, row] of Object.entries(layout.nodes)) nodes[id] = { ...row, node: this._applyNode(row.id, row.node) };
    return { ...layout, nodes };
  }

  private _applyNode(rowId: string, node: UiNodeProps): UiNodeProps {
    if ('control' in node && node.control && (node.control.type === 'switch' || node.control.type === 'select') && !node.control.setting) {
      const value = this._controls.get(rowId);
      if (value !== undefined) return { ...node, control: { ...node.control, value } } as UiNodeProps;
    }
    return node;
  }
}

/**
 * Клієнтський інтерцептор прев'ю: стоїть між Web UI і сервером, компоненти про нього не знають.
 * - Читання: індекс і живі сторінки — з сервера; живі сторінки доповнені вузлами з позначкою «прев'ю»; цілком нові
 *   сторінки — тестові дані з фабрик `mocks/modules/`.
 * - Налаштування: на сервер не йдуть, значення лягає в стейт клієнта патчем, як від сервера (`PreviewStore.live`).
 * - Перемикачі / вибір на дії: значення міняється локально і видно після перечитування сторінки.
 * - Решта дій (кнопки, меню): інтерцептор кидає `PreviewActionError`, обробник з лейауту показує, що в прев'ю вона
 *   заборонена.
 * - Живий стейт (`live`) — від сервера, з початковими значеннями моків і налаштуваннями прев'ю зверху; без Mac —
 *   той самий стейт без сервера.
 */
export function withPreview(source: UiSource): UiSource {
  const ids = new Set(mockPages().map((p) => p.id));
  const store = new PreviewStore();
  const tagged = (inner: string | null) => `${inner ?? ''}${TAG_SEPARATOR}${store.version}`;
  return {
    async shell(tag) {
      const result = await source.shell(tag);
      if (result === null) return null;
      return { tag: result.tag, data: mergeShell(result.data ?? EMPTY_SHELL) };
    },
    async page(pageId, tag): Promise<Tagged<UiPageLayout> | null | undefined> {
      const cut = tag?.lastIndexOf(TAG_SEPARATOR) ?? -1;
      // Тег з тією ж версією змін — можна питати сервер про його власний тег; інакше беремо сторінку повністю.
      const inner = tag && cut >= 0 && tag.slice(cut + 1) === String(store.version) ? tag.slice(0, cut) || null : null;
      if (ids.has(pageId)) {
        if (inner === MOCK_TAG) return null;
        const page = mockPages().find((p) => p.id === pageId);
        if (!page) return undefined;
        return { tag: tagged(MOCK_TAG), data: store.serve(normalizeMockPage({ ...page, children: [PREVIEW_NOTICE, ...page.children] })) };
      }
      const result = await source.page(pageId, inner);
      if (!result) return result;
      return { tag: tagged(result.tag), data: store.serve(patchLayout(result.data, PATCHES, new Date())) };
    },
    async send(event) {
      if (event.type === 'setting') return store.setting(event.change);
      if (store.control(event.action)) return;
      const error = new PreviewActionError(event);
      if (onPreviewAction) {
        onPreviewAction(error);
        error.handled = true;
      }
      throw error;
    },
    live: store.live(source.live?.bind(source)),
  };
}
