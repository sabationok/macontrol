import { MacPermissionsService } from '../mac-permissions/mac-permissions.service';
import { SecurityPolicyService } from '../security/services/security-policy.service';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { type Observable, Subject, debounceTime, distinctUntilChanged, map, merge, skip } from 'rxjs';
import type {
  AppDicts,
  AppState,
  LiveValue,
  SettingDefinition,
  SettingValue,
  UiEvent,
  UiNode,
  UiPage,
  UiPageLayout,
  UiScope,
  UiSection,
  UiShell,
} from '@macontrol/contracts';
import { type BotMenu, type BotNamespace, BotRouterService, type BotViaInfo } from '../bot';
import { BotJournalService, type BotEventCreate } from '../bot-journal';
import { API_ERROR_CODES, AppException } from '../common/app-exception';
import { MacBridgeService } from '../mac-bridge/services/mac-bridge.service';
import { SettingsService } from '../settings/settings.service';
import { TelegramNotificationsService } from '../telegram/notifications';
import { buildSettingNode } from './helpers/build-setting-node';
import { filterNodesByScope } from './helpers/filter-nodes-by-scope';
import { isVisibleInScope } from './helpers/is-visible-in-scope';
import { isValidSettingValue } from './helpers/is-valid-setting-value';
import { contentRev, normalizePage } from './helpers/normalize-page';
import { resolveSettingValue } from './helpers/resolve-setting-value';
import { defaultHint } from './helpers/power-settings-block';
import { findSettingKey, powerSourceOf, settingKeyFor, type PowerSourceKey, type ResolvedSettingKey } from './helpers/setting-power';
import { validateModuleManifest } from './helpers/validate-module-manifest';
import { DOCK_PAGE_ID } from './constants/dock-page';
import { MACONTROL_BOT } from './constants/macontrol-bot';
import { AGENT_ENABLED_KEY, AGENT_MODULE } from './bot/constants/agent-enabled';
import { LiveChartsService } from './live-charts.service';
import { MAC_MODULES, type MacModule, type ModuleContext, type ModulesStatus, type StatusFields } from './types/mac-module';
import type { ModuleSessionView, ModuleSessionsPort } from './types/module-sessions-port';
import type { ModuleSource } from './types/module-source';
import { ModuleOrderService } from './services/module-order.service';
import { settingDictId } from './helpers/build-setting-node';

/** Системна сторінка «Налаштування»: її будує сам реєстр, не модуль. */
const SETTINGS_PAGE_ID = 'settings';
/**
 * Вкладка «Вигляд» «Налаштувань»: назву дає сервер, а вміст (тема, таймер) малює кожен клієнт сам за id сторінки —
 * погоджений виняток про тему (CLAUDE.md, «Who owns what»). Вузлів у сторінки немає.
 */
const SETTINGS_APPEARANCE_PAGE_ID = 'settings-appearance';

/**
 * Реєстр модулів MaControl: з них будуються індекс роутів і сторінки (по одній, таблицею вузлів), сюди приходять дії
 * та налаштування. Повного дерева застосунку немає ніде (скіл `sdui`, docs/sdui.md).
 */
@Injectable()
export class ModulesService {
  readonly settingChanged$ = new Subject<{ module: string; key: string; value: SettingValue }>();
  /**
   * Дані модуля змінились поза Mac і налаштуваннями (мережі, viewer relay, журнал): AppState перераховує `live`.
   * Layout від даних не залежить і не перезбирається (docs/sdui.md «Статичне збирання»).
   */
  readonly dataChanged$ = new Subject<void>();
  /**
   * Індекс роутів змінив власник (порядок меню): єдина подія, після якої layout збирається заново. Від даних не
   * приходить ніколи.
   */
  readonly layoutChanged$ = new Subject<void>();
  /** Перевизначення сесії змінилось: лише стейт (`sessionSettings*`), сторінки не перебудовуються. */
  readonly overrideChanged$ = new Subject<void>();
  private readonly _byId: Map<string, MacModule>;
  /** Сторінка → модуль з останнього збирання індексу: `buildPage` будує спершу його. */
  private readonly _pageOwner = new Map<string, string>();
  /**
   * Сторінки, зібрані раз (як OpenAPI на старті): від даних не залежать, тож живуть до зміни порядку меню.
   * Індекс і таблиці по scope — з них же, теж раз.
   */
  private _built: Promise<UiPage[]> | null = null;
  private readonly _shells = new Map<UiScope, UiShell>();
  private readonly _layouts = new Map<string, UiPageLayout | null>();
  /** Сесії Awake і Sleeper (MacSessionsService, лише standalone): пауза і перевизначення для сесії. */
  private _sessions: ModuleSessionsPort | null = null;

  constructor(
    @Inject(MAC_MODULES) modules: MacModule[],
    private readonly _bridge: MacBridgeService,
    private readonly _settings: SettingsService,
    private readonly _router: BotRouterService,
    private readonly _journal: BotJournalService,
    private readonly _liveCharts: LiveChartsService,
    private readonly _permissions: MacPermissionsService,
    private readonly _order: ModuleOrderService,
    private readonly _security: SecurityPolicyService,
    notifications: TelegramNotificationsService,
  ) {
    this._byId = new Map(modules.map((module) => [module.id, module]));
    // Задекларовані частини маніфесту: перевірка на старті і реєстрація джерела сповіщень замість виклику в модулі.
    for (const module of modules) {
      validateModuleManifest(module);
      if (module.notifications) notifications.register(module.notifications);
    }
  }

  /** Власні джерела живих значень усіх модулів (`MacModule.liveChanged$`): AppState перезбирається. */
  get liveChanged$(): Observable<void> {
    return merge(...[...this._byId.values()].flatMap((module) => (module.liveChanged$ ? [module.liveChanged$] : [])));
  }

  /** `live` AppState: живі значення кожного увімкненого модуля під його id. */
  liveState(): Record<string, Record<string, LiveValue>> {
    const live: Record<string, Record<string, LiveValue>> = {};
    for (const module of this._byId.values()) {
      const summary = this._liveCharts.summaries(module.id);
      if (!module.live && !summary) continue;
      const ctx = this.context(module.id);
      if (module.disabled?.(ctx)) continue;
      live[module.id] = { ...(module.live?.(ctx) ?? {}), ...(summary ? { summary } : {}) };
    }
    return live;
  }

  /** `dicts` AppState: довідники кожного увімкненого модуля під ID `<модуль>.<назва>`. */
  dictsState(): AppDicts {
    const dicts: AppDicts = { options: {}, actions: {} };
    for (const module of this._byId.values()) {
      // Статичні варіанти селектів налаштувань: на них посилається кожен вузол (`buildSettingNode`).
      for (const definition of module.settings) {
        if (definition.type === 'select' && !definition.dict && definition.options?.length) dicts.options[settingDictId(module.id, definition.key)] = definition.options;
      }
      if (!module.dicts) continue;
      const ctx = this.context(module.id);
      if (module.disabled?.(ctx)) continue;
      const own = module.dicts(ctx);
      for (const [name, options] of Object.entries(own.options ?? {})) dicts.options[`${module.id}.${name}`] = options;
      for (const [name, actions] of Object.entries(own.actions ?? {})) dicts.actions[`${module.id}.${name}`] = actions;
    }
    return dicts;
  }

  /** Модулі в порядку меню (ModuleOrderService): від нього — порядок сторінок і модулів в індексі роутів. */
  list(): MacModule[] {
    return this._order.sort([...this._byId.values()]);
  }

  /** Новий порядок меню: лише відомі модулі; індекс роутів перебудовується. */
  reorder(ids: string[]) {
    this._order.set(ids.filter((id) => this._byId.has(id)));
    this._built = null;
    this._shells.clear();
    this._layouts.clear();
    this.layoutChanged$.next();
  }

  /** MacSessionsService реєструє себе на старті: він сам залежить від реєстру, тож не через конструктор. */
  registerSessions(port: ModuleSessionsPort) {
    this._sessions = port;
  }

  /** `charts` — реєстр графіків збирання сторінки; без нього графіки будуються, але тіків не отримують. */
  context(moduleId: string): ModuleContext {
    const module = this._find(moduleId);
    // Звичайний get-аксесор у літералі бачить сам літерал, тож сервіс беремо в змінну.
    const bridge = this._bridge;
    return {
      get mac() {
        return bridge.state;
      },
      settingDefinition: (key: string) => this._definition(module, key).definition,
      get power() {
        return powerSourceOf(bridge.state);
      },
      setting: <T extends SettingValue>(key: string, ofModule?: string) => this._readSetting(ofModule ? this._find(ofModule) : module, key) as T,
      settingFor: <T extends SettingValue>(key: string, power?: PowerSourceKey) =>
        this.settingFor(module.id, key, power ?? powerSourceOf(bridge.state)) as T,
      session: () => this._sessionsFor(module.id)?.session(module.id) ?? null,
      sessionSetting: <T extends SettingValue>(key: string, power?: PowerSourceKey) =>
        this.sessionSetting(module.id, key, power ?? powerSourceOf(bridge.state)) as T,
      pauseSession: (source) => this._requireSessions(module.id).pause(module.id, source),
      resumeSession: (source) => this._requireSessions(module.id).resume(module.id, source),
      settingNode: (key: string, ofModule?: string): UiNode => {
        const owner = ofModule ? this._find(ofModule) : module;
        return buildSettingNode(owner.id, this._definition(owner, key).definition, { key });
      },
      liveChart: (spec) => this._liveCharts.register(module.id, spec),
      liveSummary: (id, compute) => this._liveCharts.registerSummary(module.id, id, compute),
      missingPermission: (permission) => this._permissions.missing(module.id, permission),
      sendToMac: (command, source) => {
        bridge.sendCommand(command, source);
      },
      status: () => this.status(),
    };
  }

  /** Значення налаштування модуля за замовчуванням для джерела живлення (`<key>Battery` для `power: 'both'`). */
  settingFor(moduleId: string, key: string, power: PowerSourceKey): SettingValue {
    const module = this._find(moduleId);
    return this._readSetting(module, settingKeyFor(this._definition(module, key).definition, power));
  }

  /** Діюче для сесії модуля значення: перевизначення сесії (або чернетки наступної) чи значення за замовчуванням. */
  sessionSetting(moduleId: string, key: string, power: PowerSourceKey): SettingValue {
    const module = this._find(moduleId);
    const { definition } = this._definition(module, key);
    const valueKey = settingKeyFor(definition, power);
    const override = this._sessionsFor(moduleId)?.override(moduleId, valueKey);
    return override !== undefined && isValidSettingValue(definition, override) ? override : this._readSetting(module, valueKey);
  }

  /**
   * Сесія модуля, яку веде сервер: null — сесії немає; undefined — сесії модуля веде не сервер (стара аппка), тоді
   * вони лише в стані Mac.
   */
  serverSession(moduleId: string): ModuleSessionView | null | undefined {
    const port = this._sessionsFor(moduleId);
    return port ? port.session(moduleId) : undefined;
  }

  /** Спільний стан: кожен модуль пише у свій ключ. Поля з null відкидаються, модуль без полів — без ключа. */
  status(): ModulesStatus {
    const status: ModulesStatus = {};
    for (const module of this._byId.values()) {
      const entries = Object.entries(module.status?.(this.context(module.id)) ?? {}).filter(([, value]) => value !== null);
      if (entries.length > 0) status[module.id] = Object.fromEntries(entries) as StatusFields;
    }
    return status;
  }

  /** Індекс роутів для scope: модулі (вимкнені теж, сірими), сторінки без вузлів, назви. Збирається раз. */
  async buildShell(scope: UiScope): Promise<UiShell> {
    const pages = await this._pages();
    const cached = this._shells.get(scope);
    if (cached) return cached;
    const shell = this._shell(pages, scope);
    this._shells.set(scope, shell);
    return shell;
  }

  /** Одна сторінка таблицею вузлів з кешу статичного збирання; null — такої немає або вона поза scope. */
  async buildPage(pageId: string, scope: UiScope): Promise<UiPageLayout | null> {
    const pages = await this._pages();
    const key = `${scope}:${pageId}`;
    if (this._layouts.has(key)) return this._layouts.get(key) ?? null;
    const page = pages.find((item) => item.id === pageId) ?? (pageId === DOCK_PAGE_ID ? this._dockPage() : undefined);
    // Невідомий id не кешується: id приходить від клієнта, кеш мають лише справжні сторінки.
    if (!page) return null;
    const layout = this._layout(page, scope);
    this._layouts.set(key, layout);
    return layout;
  }

  /** Індекс і всі сторінки scope таблицями (Upstash, relay) з того самого кешу. */
  async buildAll(scope: UiScope): Promise<{ shell: UiShell; pages: UiPageLayout[] }> {
    const pages = await this._pages();
    const layouts = await Promise.all(pages.map((page) => this.buildPage(page.id, scope)));
    return { shell: await this.buildShell(scope), pages: layouts.flatMap((layout) => layout ?? []) };
  }

  /** Статичне збирання: усі сторінки раз; повторний виклик чекає те саме. */
  private _pages(): Promise<UiPage[]> {
    this._built ??= this._collect();
    return this._built;
  }

  private _shell(all: UiPage[], scope: UiScope): UiShell {
    const pages = all.filter((page) => isVisibleInScope(page, scope)).map(({ children: _children, ...info }) => info);
    const shell: Omit<UiShell, 'rev'> = {
      app: { title: 'MaControl' },
      modules: this.list().map((module) => {
        const disabled = module.disabled?.(this.context(module.id));
        return {
          id: module.id,
          title: module.title,
          icon: module.icon,
          permissions: module.permissions,
          ...(disabled ? { disabled } : {}),
          ...(module.disabledBind ? { bind: module.disabledBind } : {}),
          ...(module.parent ? { parent: module.parent } : {}),
        };
      }),
      pages,
    };
    return { rev: contentRev(shell), ...shell };
  }

  /** Сторінки всіх увімкнених модулів і «Налаштування» в порядку меню, ще вкладені (джерело для нормалізації). */
  private async _collect(): Promise<UiPage[]> {
    const pages: UiPage[] = [];
    for (const module of this.list()) {
      const ctx = this.context(module.id);
      if (module.disabled?.(ctx)) continue;
      const own = await module.pages(ctx);
      for (const page of own) this._pageOwner.set(page.id, module.id);
      pages.push(...own);
    }
    pages.push(this._settingsPage(), this._settingsAppearancePage());
    return pages;
  }

  /** Scope-фільтр і нормалізація. */
  private _layout(page: UiPage, scope: UiScope): UiPageLayout | null {
    if (!isVisibleInScope(page, scope)) return null;
    return normalizePage({ ...page, children: filterNodesByScope(page.children, scope) });
  }

  /** Namespace-и бота MaControl (модулі з `@Bot`): команди й стартовий екран Telegram. */
  botNamespaces(): BotNamespace[] {
    return this._router.namespaces(MACONTROL_BOT);
  }

  /** Екран бота модуля з його контекстом; невідомий шлях — головний. */
  async screen(moduleId: string, screen: string, source: ModuleSource): Promise<BotMenu | null> {
    return this._journaled({ source, type: 'screen', namespace: moduleId, name: screen }, () => this._screen(moduleId, screen, source));
  }

  /**
   * Кнопка SDUI, Telegram чи Mac: дія йде в `@BotAction` модуля (namespace = id модуля),
   * налаштування — в SettingsService. Кожен виклик іде в журнал бота з джерелом і проксі (`via.proxy`), якщо він був.
   * `via` цілком бачить і сама дія (`@BotVia`): адмін-дії відмовляють проксі та груповому чату.
   */
  async dispatch(event: UiEvent, source: ModuleSource, via: BotViaInfo = {}): Promise<void> {
    const proxy = via.proxy ?? null;
    const entry: BotEventCreate =
      event.type === 'action'
        ? { source, proxy, type: 'action', namespace: event.action.module, name: event.action.name }
        : { source, proxy, type: 'setting', namespace: event.change.module, name: `${event.change.key} = ${String(event.change.value)}` };
    await this._journaled(entry, () => this._dispatch(event, source, via));
  }

  /** Виконує виклик і пише його в журнал бота з результатом; помилку пробрасує далі. */
  private async _journaled<T>(entry: BotEventCreate, run: () => Promise<T>): Promise<T> {
    try {
      const result = await run();
      this._journal.record(entry);
      return result;
    } catch (error) {
      this._journal.record({ ...entry, ok: false, error: error instanceof Error ? error.message : String(error) });
      throw error;
    }
  }

  /** Вимкнений агент відмовляє Telegram і вебу; Mac-аппка (власник, і вмикач теж там) проходить завжди. */
  private _assertAgentOn(source: ModuleSource) {
    if (source === 'mac') return;
    if (this._readSetting(this._find(AGENT_MODULE), AGENT_ENABLED_KEY) === false) {
      throw new AppException(API_ERROR_CODES.agentDisabled, 'Агент вимкнено на Mac', HttpStatus.SERVICE_UNAVAILABLE);
    }
  }

  private async _screen(moduleId: string, screen: string, source: ModuleSource): Promise<BotMenu | null> {
    this._assertAgentOn(source);
    this._find(moduleId);
    return this._router.screen({
      bot: MACONTROL_BOT,
      namespace: moduleId,
      name: screen,
      params: {},
      source,
      context: this.context(moduleId),
    });
  }

  private async _dispatch(event: UiEvent, source: ModuleSource, via: BotViaInfo): Promise<void> {
    this._assertAgentOn(source);
    // Політика каналів («Безпека»): група команди має бути дозволена в каналі, яким вона прийшла.
    this._security.assert(event, source, via);
    if (event.type === 'action') {
      const { module: moduleId, name, params } = event.action;
      this._find(moduleId);
      if (!this._router.hasAction(MACONTROL_BOT, moduleId, name)) {
        throw new AppException(API_ERROR_CODES.invalidCommand, `Unknown action ${moduleId}.${name}`);
      }
      await this._router.action({
        bot: MACONTROL_BOT,
        namespace: moduleId,
        name,
        params: params ?? {},
        source,
        via,
        context: this.context(moduleId),
      });
      return;
    }

    const { module: moduleId, key, value } = event.change;
    const module = this._find(moduleId);
    const definition = findSettingKey(module.settings, key)?.definition;
    if (!definition || !isValidSettingValue(definition, value)) {
      throw new AppException(API_ERROR_CODES.invalidCommand, `Invalid setting ${moduleId}.${key}`);
    }
    // Налаштування SwiftUI міняють лише Mac і Telegram, не Web UI — ні напряму, ні через проксі.
    if (definition.scope === 'mac' && source === 'web') {
      throw new AppException(API_ERROR_CODES.invalidCommand, `Setting ${moduleId}.${key} is Mac-only`);
    }
    if (event.change.target === 'session') {
      // Перевизначення лише для сесії: значення за замовчуванням не міняється, клієнти отримують його стейтом.
      // `power: 'current'` — ключ визначення для поточного джерела живлення (рядок «Тривалість» над стартом).
      const valueKey = event.change.power === 'current' ? settingKeyFor(definition, powerSourceOf(this._bridge.state)) : key;
      const refused = this._requireSessions(moduleId).writeOverride({ module: moduleId, key: valueKey, value });
      if (refused) throw new AppException(API_ERROR_CODES.invalidCommand, refused);
      this.overrideChanged$.next();
      return;
    }
    const rejected = module.rejectSetting?.(key, value, this.context(moduleId));
    if (rejected) throw new AppException(API_ERROR_CODES.invalidCommand, rejected);
    this._settings.set(moduleId, key, value);
    this.settingChanged$.next({ module: moduleId, key, value });
    await module.onSettingChanged?.(key, value, this.context(moduleId));
  }

  /**
   * `sessionSettings` / `sessionSettingsNow` AppState: для модулів із сесіями — діюче значення кожного ключа (з
   * джерелом живлення) і підпис значення модуля; `Now` — те саме для поточного джерела під ключем визначення.
   */
  sessionSettingsState(): Pick<AppState, 'sessionSettings' | 'sessionSettingsNow'> {
    const all: AppState['sessionSettings'] = {};
    const now: AppState['sessionSettingsNow'] = {};
    const current = powerSourceOf(this._bridge.state);
    for (const moduleId of this._sessions?.modules ?? []) {
      const module = this._byId.get(moduleId);
      if (!module) continue;
      const values: AppState['sessionSettings'][string] = {};
      const nowValues: AppState['sessionSettingsNow'][string] = {};
      for (const definition of module.settings) {
        for (const power of ['ac', 'battery'] as const) {
          const key = settingKeyFor(definition, power);
          const entry = {
            value: this.sessionSetting(moduleId, definition.key, power),
            hint: defaultHint(definition, this.settingFor(moduleId, definition.key, power)),
          };
          values[key] = entry;
          if (power === current) nowValues[definition.key] = { ...entry, key };
        }
      }
      all[moduleId] = values;
      now[moduleId] = nowValues;
    }
    return { sessionSettings: all, sessionSettingsNow: now };
  }

  /** Усі налаштування як `<module>.<key>` → значення (з default): знімок для Mac-аппки. */
  settingsSnapshot(): Record<string, SettingValue> {
    const snapshot: Record<string, SettingValue> = {};
    for (const module of this._byId.values()) {
      for (const definition of module.settings) {
        snapshot[`${module.id}.${definition.key}`] = this._readSetting(module, definition.key);
        if (definition.power === 'both') {
          const battery = settingKeyFor(definition, 'battery');
          snapshot[`${module.id}.${battery}`] = this._readSetting(module, battery);
        }
      }
    }
    return snapshot;
  }

  private _sessionsFor(moduleId: string): ModuleSessionsPort | null {
    return this._sessions?.modules.includes(moduleId) ? this._sessions : null;
  }

  private _requireSessions(moduleId: string): ModuleSessionsPort {
    const port = this._sessionsFor(moduleId);
    if (!port) throw new AppException(API_ERROR_CODES.invalidCommand, `Сесії модуля ${moduleId} веде не сервер: пауза і налаштування сесії недоступні`);
    return port;
  }

  private _find(moduleId: string): MacModule {
    const module = this._byId.get(moduleId);
    if (!module) throw new AppException(API_ERROR_CODES.invalidCommand, `Unknown module ${moduleId}`);
    return module;
  }

  /** Визначення за ключем, зокрема `<key>Battery`. */
  private _definition(module: MacModule, key: string): ResolvedSettingKey {
    const resolved = findSettingKey(module.settings, key);
    if (!resolved) throw new Error(`Unknown setting ${module.id}.${key}`);
    return resolved;
  }

  /**
   * Збережене значення або default. Значення від акумулятора, якого ще не задали, — те, що від мережі: до розділення
   * за живленням одне значення діяло на обидва.
   */
  private _readSetting(module: MacModule, key: string): SettingValue {
    const { definition, battery } = this._definition(module, key);
    if (!battery) return resolveSettingValue(definition, this._settings.get(module.id, key));
    const stored = this._settings.get(module.id, key);
    return stored !== undefined && isValidSettingValue(definition, stored) ? stored : this._readSetting(module, definition.key);
  }

  /**
   * Меню Dock Mac-аппки: секція з назвою модуля на кожен увімкнений модуль, що дав пункти, у порядку меню. Сторінка
   * лише для scope mac і не в індексі роутів (Upstash і web її не бачать).
   */
  private _dockPage(): UiPage {
    const children: UiNode[] = [];
    for (const module of this.list()) {
      const ctx = this.context(module.id);
      if (!module.dockMenu || module.disabled?.(ctx)) continue;
      const items = module.dockMenu(ctx);
      if (items.length > 0) children.push({ id: `dock-${module.id}`, type: 'section', title: module.title, children: items });
    }
    return {
      id: DOCK_PAGE_ID,
      module: 'host',
      title: 'Меню Dock',
      icon: { symbol: 'dock.rectangle', tone: 'gray' },
      group: 'system',
      scope: 'mac',
      children,
    };
  }

  /**
   * Налаштування з полем page показує сама сторінка модуля, тому на «Налаштуваннях» їх немає. Налаштування з полем
   * section ідуть у спільну секцію (напр. «Інтерфейс»), вона стоїть перед секціями модулів.
   */
  private _settingsPage(): UiPage {
    const shared = new Map<string, UiSection>();
    const sections: UiSection[] = [];
    for (const module of this._byId.values()) {
      const own: UiNode[] = [];
      for (const definition of module.settings) {
        if (definition.page !== undefined) continue;
        const node = buildSettingNode(module.id, definition);
        if (!definition.section) {
          own.push(node);
          continue;
        }
        const { id, title } = definition.section;
        const section = shared.get(id) ?? { id: `settings-${id}`, type: 'section', title, children: [] };
        section.children.push(node);
        shared.set(id, section);
      }
      if (own.length === 0) continue;
      sections.push({ id: `settings-${module.id}`, type: 'section', title: module.title, children: own });
    }
    sections.unshift(...shared.values());
    const children: UiNode[] =
      sections.length > 0 ? sections : [{ id: 'settings-empty', type: 'text', text: 'Загальних налаштувань поки немає' }];
    return {
      id: SETTINGS_PAGE_ID,
      module: 'host',
      title: 'Налаштування',
      tab: 'Загальні',
      icon: { symbol: 'gearshape.fill', tone: 'gray' },
      group: 'system',
      children,
    };
  }

  /** Вкладка «Вигляд» «Налаштувань»: лише назва, вміст клієнтський (див. SETTINGS_APPEARANCE_PAGE_ID). */
  private _settingsAppearancePage(): UiPage {
    return {
      id: SETTINGS_APPEARANCE_PAGE_ID,
      module: 'host',
      title: 'Вигляд',
      icon: { symbol: 'paintbrush', tone: 'gray' },
      group: 'system',
      parent: SETTINGS_PAGE_ID,
      children: [],
    };
  }
}
