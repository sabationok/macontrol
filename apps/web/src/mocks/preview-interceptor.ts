// TODO(cleanup): прибрати разом з усією папкою `mocks/` і перемикачем прев'ю на логіні, коли нові екрани прийдуть із сервера.
import type { UiAction, UiEvent, UiNode, UiNodeProps, UiNodeRow, UiPage, UiPageInfo, UiPageLayout, UiShell } from '@macontrol/contracts';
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
const EMPTY_SHELL: UiShell = { rev: MOCK_TAG, app: { title: 'MaControl', host: "прев'ю", online: false }, modules: [], pages: [] };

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

/** Дія без `params.value`: так одна дія впізнається і для «увімк.», і для вибору з будь-яким значенням. */
function actionKey(action: UiAction): string {
  const { value: _value, ...params } = action.params ?? {};
  const sorted = Object.keys(params).sort().map((k) => [k, params[k]]);
  return `${action.module}|${action.name}|${JSON.stringify(sorted)}`;
}

/**
 * Локальний стан прев'ю замість сервера: зміни налаштувань (`module.key`) і контролок на дії (id рядка). Сторінка,
 * яку перечитують після події, віддається вже з цими значеннями — так кожен перемикач і вибір клікабельний.
 */
class PreviewStore {
  version = 0;
  private readonly _settings = new Map<string, Value>();
  private readonly _controls = new Map<string, Value>();
  /** Останні віддані сторінки без змін: у них шукаємо контролку, що надіслала дію. */
  private readonly _served = new Map<string, UiPageLayout>();

  serve(layout: UiPageLayout): UiPageLayout {
    this._served.set(layout.id, layout);
    return this._apply(layout);
  }

  /** `target: 'session'` — перевизначення сесії, окремо від значення за замовчуванням. */
  setting(module: string, key: string, value: Value, target?: 'session'): void {
    this._settings.set(settingId(module, key, target), value);
    this.version++;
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
    if (this._settings.size === 0 && this._controls.size === 0) return layout;
    const nodes: Record<string, UiNodeRow> = {};
    for (const [id, row] of Object.entries(layout.nodes)) nodes[id] = { ...row, node: this._applyNode(row.id, row.node) };
    return { ...layout, nodes };
  }

  private _applyNode(rowId: string, node: UiNodeProps): UiNodeProps {
    const setting = (module: string, key: string, target?: 'session') => this._settings.get(settingId(module, key, target));
    if (node.type === 'switch' || node.type === 'select') {
      const value = setting(node.module, node.key, node.target);
      if (value !== undefined) return { ...node, value } as UiNodeProps;
    }
    if (node.type === 'input' && setting(node.module, node.key) !== undefined) {
      return { ...node, value: setting(node.module, node.key) } as UiNodeProps;
    }
    if (node.type === 'tabs' && node.setting && setting(node.setting.module, node.setting.key) !== undefined) {
      return { ...node, value: String(setting(node.setting.module, node.setting.key)) };
    }
    if ('control' in node && node.control && (node.control.type === 'switch' || node.control.type === 'select')) {
      const value = node.control.setting ? setting(node.control.setting.module, node.control.setting.key, node.control.setting.target) : this._controls.get(rowId);
      if (value !== undefined) return { ...node, control: { ...node.control, value } } as UiNodeProps;
    }
    return node;
  }
}

/**
 * Клієнтський інтерцептор прев'ю: стоїть між Web UI і сервером, компоненти про нього не знають.
 * - Читання: індекс і живі сторінки — з сервера; живі сторінки доповнені вузлами з позначкою «прев'ю»; цілком нові
 *   сторінки — тестові дані з фабрик `mocks/modules/`.
 * - Налаштування й перемикачі / вибір на дії: на сервер не йдуть, значення міняється локально (`PreviewStore`) і
 *   видно після перечитування сторінки, як після відповіді сервера.
 * - Решта дій (кнопки, меню): інтерцептор кидає `PreviewActionError`, обробник з лейауту показує, що в прев'ю вона
 *   заборонена.
 * - Живий стейт (`live`) — читання, лишається від сервера.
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
      if (event.type === 'setting') return store.setting(event.change.module, event.change.key, event.change.value, event.change.target);
      if (store.control(event.action)) return;
      const error = new PreviewActionError(event);
      if (onPreviewAction) {
        onPreviewAction(error);
        error.handled = true;
      }
      throw error;
    },
    live: source.live?.bind(source),
  };
}

/** Ключ значення в сховищі прев'ю; перевизначення сесії — окремо від значення за замовчуванням. */
function settingId(module: string, key: string, target?: 'session'): string {
  return target ? `${module}.${key}@${target}` : `${module}.${key}`;
}
