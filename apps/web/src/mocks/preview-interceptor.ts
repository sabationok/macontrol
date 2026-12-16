// Інтерцептор stage preview (owner, 2026-12-05): лише на stage preview; на dev і production не вмикається.
import { applyStatePatch, NULL_OPTION_VALUE, readStatePath, settingStatePath } from '@macontrol/contracts';
import type { AppState, LiveMessage, SettingRef, StatePatchOp, UiEvent, UiNotify, UiNodeProps, UiNodeRow, UiOption, UiPage, UiPageInfo, UiPageLayout, UiShell } from '@macontrol/contracts';
import type { Tagged } from '@/live/pairing/agent-api';
import type { UiSource } from '@/live/sources';
import type { ErrorNotifier } from '@/sdui/runtime';
import type { MockModule, MockReply } from './mock-module';
import { normalizeMockPage, pageInfo } from './normalize-mock-page';
import { patchedPageIds, patchLayout } from './patch-page';
import { previewNetworksMock } from './preview-networks';

/** Модулі з мок-сторінками. Новий екран без сервера — ще одна фабрика тут. */
const MOCK_MODULES: MockModule[] = [previewNetworksMock];
// Модуль, якого сервер не віддає, додається лише разом із власними сторінками: самі доповнення його не створюють.

const MOCK_TAG = 'mock';

function mockPages(): UiPage[] {
  const now = new Date();
  return MOCK_MODULES.flatMap((m) => m.pages?.(now) ?? []);
}

const PATCHES = MOCK_MODULES.flatMap((m) => m.patches ?? []);
/** Що з мок-API Vercel (`/api/mock/stats/<name>`) класти в стейт і куди. */
const STATS = MOCK_MODULES.flatMap((m) => m.stats ?? []);
/** Маршрути мок-API за модулем: `module → name → відповідь`. */
const ROUTES = new Map(MOCK_MODULES.filter((m) => m.routes).map((m) => [m.moduleId, m.routes!]));
const PATCHED = patchedPageIds(PATCHES);
const PREVIEW_STATUS = { label: "прев'ю", tone: 'orange' } as const;

/** Індекс, коли прев'ю-сервер ще нічого не опублікував: прев'ю тоді показує самі мок-модулі. */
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

/** Помилка інтерцептора: код завжди з префіксом `INTERCEPTOR_`, за ним її впізнає `interceptorNotice`. */
export class InterceptorError extends Error {
  constructor(readonly code: `INTERCEPTOR_${string}`, message: string) {
    super(message);
    this.name = 'InterceptorError';
  }
}

const INTERCEPTOR_PREFIX = 'INTERCEPTOR_';

/**
 * Обробник помилок інтерцептора для клієнта API (`ServerRuntimeProvider.notifyError`): впізнає код з префіксом і
 * показує тост «прев'ю». Решта помилок — `null`, звичайний шлях.
 */
export const interceptorNotice: ErrorNotifier = (error) => {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code !== 'string' || !code.startsWith(INTERCEPTOR_PREFIX)) return null;
  return { kind: 'warning', title: "Прев'ю", detail: (error as Error).message };
};

type Value = string | number | boolean | null;

/** Затримка відповіді мок-API: як мережа, щоб клієнт показав «летить» так само, як із сервером. */
const LATENCY_MS = 350;

interface MockSetting {
  ref: SettingRef;
  options?: UiOption[];
  custom?: boolean;
}

/** Адреса значення, яке читає контрол, включно з чернеткою до старту сесії. */
function settingValuePath(ref: SettingRef, state: AppState): string {
  let path = settingStatePath(ref, state);
  if (ref.target === 'session' && !ref.key.startsWith('draft.') && readStatePath(state, path.slice(0, path.indexOf('.session.settings.')) + '.session') == null) {
    path = path.replace('.session.settings.', '.draft.settings.');
  }
  const value = readStatePath(state, path);
  return value && typeof value === 'object' && Object.hasOwn(value, 'on') ? `${path}.on` : path;
}

const NUMERIC_OPTION = /^-?\d+(\.\d+)?$/;

function decodeValue(value: Value, setting?: MockSetting): Value {
  if (setting?.custom && typeof value === 'string' && NUMERIC_OPTION.test(value)) return Number(value);
  const options = setting?.options;
  if (typeof value !== 'string' || !options?.some((option) => option.value === value)) return value;
  if (value === NULL_OPTION_VALUE) return null;
  return options.every((option) => option.value === NULL_OPTION_VALUE || NUMERIC_OPTION.test(option.value)) ? Number(value) : value;
}

/** Вузол налаштування зі значенням у пропах: адреса, значення і вузол без нього. */
function takeSettingValue(node: UiNodeProps): { setting: MockSetting; value: Value; node: UiNodeProps } | null {
  const props = node as Record<string, unknown>;
  if ((props.type === 'switch' || props.type === 'select' || props.type === 'input') && typeof props.module === 'string' && typeof props.key === 'string' && isValue(props.value)) {
    const { value, ...rest } = props;
    return {
      setting: { ref: props as unknown as SettingRef, custom: props.type === 'select' && !!props.custom, options: props.type === 'select' ? props.options as UiOption[] | undefined : undefined },
      value,
      node: rest as unknown as UiNodeProps,
    };
  }
  if ('control' in node && node.control && (node.control.type === 'switch' || node.control.type === 'select') && node.control.setting && isValue(node.control.value)) {
    const { value, ...control } = node.control;
    return {
      setting: { ref: node.control.setting, custom: node.control.type === 'select' && !!node.control.custom, options: node.control.type === 'select' ? node.control.options : undefined },
      value,
      node: { ...node, control } as UiNodeProps,
    };
  }
  return null;
}

function isValue(value: unknown): value is Value {
  return value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

/**
 * Мок-API прев'ю замість сервера: стейт, який віддав би сервер, і відповіді на події з таблиці маршрутів. Не
 * розрізняє, що натиснули: подія або має маршрут, або відхиляється. Зміни йдуть клієнту живим каналом, як від сервера.
 */
class PreviewStore {
  /** Шлях стейту → значення налаштування, змінене в прев'ю: накладається на кожен стейт і патч сервера. */
  private readonly _overlay = new Map<string, unknown>();
  private readonly _settings = new Map<string, MockSetting>();
  /**
   * Початкові значення мок-налаштувань: мок-сторінка — «сервер» прев'ю, тож її значення йдуть у стейт, а не
   * лишаються в сторінці. Лягають лише туди, де сервер нічого не має.
   */
  private readonly _seeds = new Map<string, unknown>();
  private _statsAsked = false;
  /** Останній стейт сервера: без Mac прев'ю показує його (або порожній) зі своїми значеннями зверху. */
  private _server: AppState | null = null;
  private _emit: ((ops: StatePatchOp[]) => void) | null = null;
  private _notify: ((notify: UiNotify) => void) | null = null;

  constructor(private readonly _fetchStat?: StatFetcher) {
    for (const op of MOCK_MODULES.flatMap((m) => m.state ?? [])) this._seeds.set(op.path, op.value);
  }

  /**
   * Статистика мок-модулів: питаємо мок-API раз на інтерцептор, відповідь — у початковий стейт (`_seeds`) і, якщо
   * клієнт уже має стейт, патчем, як від сервера. Не прийшла — вузол малюється порожнім, як без даних.
   */
  private _askStats(): void {
    if (this._statsAsked || !this._fetchStat) return;
    this._statsAsked = true;
    for (const stat of STATS) {
      this._fetchStat(stat.name)
        .then((value) => {
          if (value === undefined) return;
          this._seeds.set(stat.path, value);
          if (readStatePath(this._server, stat.path) === undefined) this._emit?.([{ path: stat.path, value }]);
        })
        .catch(() => undefined);
    }
  }

  serve(layout: UiPageLayout): UiPageLayout {
    return this._seed(layout);
  }

  /** Відповідь мок-API на подію. Налаштування — вбудований маршрут: значення за його адресою в стейті. */
  handle(event: UiEvent): MockReply | null {
    if (event.type === 'setting') {
      const state = this._compose();
      const path = settingValuePath(event.change, state);
      const setting = this._settings.get(settingStatePath(event.change));
      return { status: 200, ops: [{ path, value: decodeValue(event.change.value, setting) }] };
    }
    const route = ROUTES.get(event.action.module)?.[event.action.name];
    return route ? route(event.action.params ?? {}, this._compose()) : null;
  }

  /** Що повернув маршрут — клієнту, як від сервера: зміни стейту патчем, повідомлення — `notify`. */
  reply(reply: MockReply): void {
    for (const op of reply.ops ?? []) this._overlay.set(op.path, op.value);
    if (reply.ops?.length) this._emit?.(reply.ops);
    if (reply.notify) this._notify?.(reply.notify);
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
      const emitFull = (serverTime?: number): boolean => {
        full = true;
        return onMessage({ type: 'state.full', rev: ++rev, state: this._compose(), serverTime });
      };
      // Після обриву `_emit` лишається: перемикач у прев'ю при офлайн-Mac однаково дає патч у той самий стор.
      this._emit = (ops) => void (rev > 0 && onMessage({ type: 'state.patch', rev: ++rev, ops }));
      this._notify = (notify) => void onMessage({ type: 'notify', notify });
      this._askStats();
      if (!inner) {
        emitFull();
        return new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve(), { once: true }));
      }
      try {
        await inner((message: LiveMessage) => {
          if (message.type === 'state.full') {
            serverRev = message.rev;
            this._server = message.state;
            return emitFull(message.serverTime);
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
  private _compose(): AppState {
    const server = this._server ?? ({} as AppState);
    const seeds = this._ops(this._seeds).filter(({ path }) => readStatePath(server, path) === undefined);
    return applyStatePatch(server, [...seeds, ...this._ops(this._overlay)]);
  }

  private _ops(map: Map<string, unknown>): StatePatchOp[] {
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
      const { ref } = found.setting;
      this._settings.set(settingStatePath(ref), found.setting);
      const path = settingValuePath(ref, this._compose());
      if (this._seeds.has(path)) continue;
      const value = decodeValue(found.value, found.setting);
      this._seeds.set(path, value);
      if (!this._overlay.has(path) && readStatePath(this._server, path) === undefined) added.push({ path, value });
    }
    if (added.length > 0) this._emit?.(added);
    return nodes ? { ...layout, nodes } : layout;
  }
}

/** Значення мок-статистики за іменем; `undefined` — немає. */
export type StatFetcher = (name: string) => Promise<unknown>;

/**
 * Інтерцептор додає мок-сторінки до того, що прев'ю-сервер опублікував у сховище прев'ю-вебу.
 * - Налаштування: на сервер не йдуть, значення лягає в стейт клієнта патчем, як від сервера (`PreviewStore.live`).
 * - Дії: маршрути мок-модулів (`MockModule.routes`) відповідають, як сервер (статус, патч стейту, `notify`); дії
 *   без маршруту — помилка «не підтримується в прев'ю», як від сервера. Що за контрол її надіслав — неважливо.
 * - Статистика (`MockModule.stats`) — з мок-API через `fetchStat`: генерує і кешує її сервер Vercel, не браузер.
 */
export function withPreview(source: UiSource, fetchStat?: StatFetcher): UiSource {
  const ids = new Set(mockPages().map((p) => p.id));
  const store = new PreviewStore(fetchStat);
  return {
    async shell(tag) {
      const result = await source.shell(tag);
      if (result === null) return null;
      return { tag: result.tag, data: mergeShell(result.data ?? EMPTY_SHELL) };
    },
    async page(pageId, tag): Promise<Tagged<UiPageLayout> | null | undefined> {
      if (ids.has(pageId)) {
        if (tag === MOCK_TAG) return null;
        const page = mockPages().find((p) => p.id === pageId);
        if (!page) return undefined;
        return { tag: MOCK_TAG, data: store.serve(normalizeMockPage(page)) };
      }
      const result = await source.page(pageId, tag === MOCK_TAG ? null : tag);
      if (!result) return result;
      return { tag: result.tag, data: store.serve(patchLayout(result.data, PATCHES, new Date())) };
    },
    async send(event) {
      await new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
      const reply = store.handle(event);
      if (!reply) throw new InterceptorError('INTERCEPTOR_UNSUPPORTED', "Ця дія в прев'ю не підтримується");
      store.reply(reply);
    },
    live: store.live(source.live?.bind(source)),
  };
}
