import { assertTabsPlacement } from './helpers/assert-tabs-placement';
import { ModuleRef } from '@nestjs/core';
import { AGENT_CONFIG, type AgentConfig } from '../config/agent-config';
import { GUARD_MODULE, GUARD_SETTINGS, changeTimeout, guardTimeout } from '../guard/constants/guard-settings';
import { DEBUG_CLIENT_ACTION, DEBUG_MODULE, settingDbKey, pageId } from '@macontrol/contracts';
import { MacPermissionsService } from '../mac-permissions/mac-permissions.service';
import { SecurityPolicyService } from '../security/services/security-policy.service';
import { HttpStatus, Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { type Observable, Subject, debounceTime, distinctUntilChanged, map, merge, skip } from 'rxjs';
import { NOTICES_MODULE } from '@macontrol/contracts';
import { assertPageIds } from './helpers/assert-page-ids';
import type {
  GuardSnapshot,
  PowerVariant,
  SettingDefinition,
  SettingValue,
  UiEvent,
  UiNode,
  UiOption,
  UiPage,
  UiPageInfo,
  UiPageLayout,
  UiScope,
  UiSection,
  UiSettingChange,
  UiShell,
} from '@macontrol/contracts';
import { type BotMenu, type BotNamespace, BotRouterService, type BotViaInfo } from '../bot';
import { BotJournalService, type BotEventCreate } from '../bot-journal';
import { API_ERROR_CODES, AppException } from '../common/app-exception';
import { MacBridgeService } from '../mac-bridge/services/mac-bridge.service';
import { NoticesService } from '../notices';
import { SettingsService } from '../settings/settings.service';
import { buildSettingNode } from './helpers/build-setting-node';
import { filterNodesByScope } from './helpers/filter-nodes-by-scope';
import { isVisibleInScope } from './helpers/is-visible-in-scope';
import { isValidSettingValue } from './helpers/is-valid-setting-value';
import { contentRev, normalizePage } from './helpers/normalize-page';
import { resolveSettingValue } from './helpers/resolve-setting-value';
import { defaultHint } from './helpers/power-settings-block';
import { powerSourceOf, type PowerSourceKey } from './helpers/setting-power';
import { decodeSettingValue, optionValue } from './helpers/setting-codec';
import { validateModuleManifests, validateModuleSettings } from './helpers/validate-module-manifest';
import { scopeBanners, type ScopedPageBanner } from './helpers/scope-banners';
import { DOCK_PAGE_ID } from './constants/dock-page';
import { MACONTROL_BOT } from './constants/macontrol-bot';
import { AGENT_ENABLED_KEY, AGENT_MODULE } from './bot/constants/agent-enabled';
import { LiveChartsService } from './live-charts.service';
import { MODULE_MANIFESTS, type ModuleManifest, type ModuleContext, type ModulePagesContext, type ModulesStatus, type StatusFields } from './types/module-manifest';
import { MODULE_SESSIONS, type ModuleSessionView, type ModuleSessionsPort } from './types/module-sessions-port';
import type { ModuleSource } from './types/module-source';
import { ModuleOrderService } from './services/module-order.service';
import { leafObject, setTreePath, stateKeyOf, type StateTree } from './helpers/state-tree';

/** Ключі чернетки наступної сесії (`draft.mode`): у стейті лежать у `<m>.draft`, не в `settings`. */
const DRAFT_PREFIX = 'draft.';
const isDraftKey = (key: string) => key.startsWith(DRAFT_PREFIX);
/** Налаштування, що діють на сесію (перевизначаються для неї): без чернетки. */
const isSessionSetting = (definition: SettingDefinition) => !isDraftKey(definition.key);

/** Тривалість сесії (вибір із власним значенням у хвилинах): підпису «— за замовчуванням» не отримує. */
const hasNoDefaultHint = (definition: SettingDefinition) => definition.type === 'select' && definition.custom?.variant.kind === 'duration';

/** Гілка модуля в AppState (див. `ModulesService.moduleBranch`). */
export type ModuleBranch = Record<string, unknown>;

/** Системна сторінка «Налаштування»: її будує сам реєстр, не модуль. */
const SETTINGS_PAGE_ID = 'settings';
/**
 * Вкладка «Вигляд» «Налаштувань»: назву дає сервер, а вміст (тема, таймер) малює кожен клієнт сам за id сторінки —
 * погоджений виняток про тему (CLAUDE.md, «Who owns what»). Вузлів у сторінки немає.
 */
const SETTINGS_APPEARANCE_PAGE_ID = pageId(SETTINGS_PAGE_ID, 'appearance');

/**
 * Реєстр модулів MaControl: з них будуються індекс роутів і сторінки (по одній, таблицею вузлів), сюди приходять дії
 * та налаштування. Повного дерева застосунку немає ніде (скіл `sdui`, docs/sdui.md).
 */
@Injectable()
export class ModulesService implements OnApplicationBootstrap {
  private _pageBanners: ScopedPageBanner[] = [];
  /** `key` — шлях налаштування (`display.off`); `power` — варіант, якщо це `power: 'both'`. */
  readonly settingChanged$ = new Subject<{ module: string; key: string; value: SettingValue; power?: PowerVariant }>();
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
  private readonly _byId: Map<string, ModuleManifest>;
  /** Сторінка → модуль з останнього збирання індексу: `buildPage` будує спершу його. */
  private readonly _pageOwner = new Map<string, string>();
  /**
   * Сторінки, зібрані раз (як OpenAPI на старті): від даних не залежать, тож живуть до зміни порядку меню.
   * Індекс і таблиці по scope — з них же, теж раз.
   */
  private _built: Promise<UiPage[]> | null = null;
  private readonly _shells = new Map<UiScope, UiShell>();
  private readonly _layouts = new Map<string, UiPageLayout | null>();

  constructor(
    @Inject(MODULE_MANIFESTS) modules: ModuleManifest[],
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _moduleRef: ModuleRef,
    private readonly _bridge: MacBridgeService,
    private readonly _settings: SettingsService,
    private readonly _router: BotRouterService,
    private readonly _journal: BotJournalService,
    private readonly _liveCharts: LiveChartsService,
    private readonly _permissions: MacPermissionsService,
    private readonly _order: ModuleOrderService,
    private readonly _security: SecurityPolicyService,
    private readonly _notices: NoticesService,
  ) {
    this._byId = new Map(modules.map((module) => [module.id, module]));
    // Перевіряємо задекларовані частини маніфестів на старті.
    validateModuleManifests(modules);
    this._order.ensure(modules.map((module) => module.id));
  }

  async onApplicationBootstrap() {
    // Налаштування читаємо на старті, бо частина їх ще живі getter-и; переїде в перевірку конструктора разом із D14.
    validateModuleSettings([...this._byId.values()]);
    await this._pages();
  }

  pageBanners(): ScopedPageBanner[] {
    return this._pageBanners;
  }

  /** Власні джерела живих значень усіх модулів (`ModuleManifest.liveChanged$`): AppState перезбирається. */
  get liveChanged$(): Observable<void> {
    return merge(...[...this._byId.values()].flatMap((module) => (module.liveChanged$ ? [module.liveChanged$] : [])));
  }

  /**
   * Гілки модулів AppState: `<stateKey ?? id>` → `{ settings, draft?, session?, live?, view?, charts?, options?,
   * actions? }` (docs/state-shape-spec.md). Кожен модуль пише лише свою гілку.
   */
  moduleBranches(): Record<string, ModuleBranch> {
    const branches: Record<string, ModuleBranch> = {};
    for (const module of this._byId.values()) {
      const branch = this.moduleBranch(module);
      if (Object.keys(branch).length > 0) branches[stateKeyOf(module)] = branch;
    }
    return branches;
  }

  /**
   * Гілка одного модуля. `settings` — збережене (вкладене за крапкою, варіант живлення `{ ac, battery }`); для модулів
   * із сесіями ще `draft` (форма наступної сесії і її чинні `settings`), `session` (`getSession()` + чинні `settings`).
   * `live` — `module.live()` (сирі значення), `view` — `module.view()` разом із підсумками графіків і підказками
   * налаштувань сесії. `options`, `actions` —
   * лише в увімкнених модулів.
   */
  moduleBranch(module: ModuleManifest): ModuleBranch {
    const ctx = this.context(module.id);
    const branch: ModuleBranch = { settings: this._settingsTree(module, (definition, power) => this._readSetting(module, definition, power), (definition) => !isDraftKey(definition.key)) };
    const sessions = module.getSession !== undefined;
    if (sessions) {
      const session = module.getSession?.(ctx);
      const draft: StateTree = {};
      for (const definition of module.settings) {
        if (isDraftKey(definition.key)) setTreePath(draft, definition.key.slice(DRAFT_PREFIX.length), this._readSetting(module, definition, 'ac'));
      }
      draft.settings = this._settingsTree(module, (definition, power) => (session ? this.settingFor(module.id, definition.key, power) : this.sessionSetting(module.id, definition.key, power)), isSessionSetting);
      branch.draft = draft;
      branch.session = session ? { ...session, settings: this._settingsTree(module, (definition, power) => this.sessionSetting(module.id, definition.key, power), isSessionSetting) } : null;
    }
    if (module.disabled?.(ctx)) return branch;
    // Ряди графіків у стейт не йдуть (owner, 2026-12-10): компонент сторінки бере їх сам.
    // TODO(step 4b): data route — LiveChartsService.charts() віддасть їх запитом сторінки.
    const summary = this._liveCharts.summaries(stateKeyOf(module));
    const bot = module.botState?.();
    if (bot) branch.bot = bot;
    const live = module.live?.(ctx) ?? {};
    if (Object.keys(live).length > 0) branch.live = live;
    const view: StateTree = { ...(module.view?.(ctx) ?? {}), ...(summary ? { summary } : {}) };
    if (sessions) view.settings = this._settingsHints(module);
    if (Object.keys(view).length > 0) branch.view = view;
    if (module.dicts) {
      const own = module.dicts(ctx);
      const options: StateTree = {};
      const actions: StateTree = {};
      for (const [name, list] of Object.entries(own.options ?? {})) setTreePath(options, name, list);
      for (const [name, list] of Object.entries(own.actions ?? {})) setTreePath(actions, name, list);
      if (Object.keys(options).length > 0) branch.options = options;
      if (Object.keys(actions).length > 0) branch.actions = actions;
    }
    return branch;
  }

  /** Дерево значень налаштувань: ключ-шлях → вкладеність, `power: 'both'` → `{ ac, battery }`. */
  private _settingsTree(module: ModuleManifest, read: (definition: SettingDefinition, power: PowerVariant) => SettingValue, include: (definition: SettingDefinition) => boolean): StateTree {
    const tree: StateTree = {};
    for (const definition of module.settings) {
      if (!include(definition)) continue;
      const value = definition.power === 'both' ? leafObject({ ac: read(definition, 'ac'), battery: read(definition, 'battery') }) : read(definition, 'ac');
      setTreePath(tree, definition.key, value);
    }
    return tree;
  }

  /**
   * `view.settings.<key>.hint`: «<значення за замовчуванням> — за замовчуванням» для поточного джерела живлення, лише поки
   * значення сесії відрізняється від нього. Тривалість (вибір із «Свій…» у хвилинах) підпису не має: вона вже в рядку
   * сесії, а не в налаштуванні для окремого джерела.
   */
  private _settingsHints(module: ModuleManifest): StateTree {
    const hints: StateTree = {};
    const current = powerSourceOf(this._bridge.state);
    for (const definition of module.settings) {
      if (!isSessionSetting(definition) || hasNoDefaultHint(definition)) continue;
      const fallback = this.settingFor(module.id, definition.key, current);
      if (this.sessionSetting(module.id, definition.key, current) === fallback) continue;
      setTreePath(hints, `${definition.key}.hint`, defaultHint(definition, fallback));
    }
    return hints;
  }

  /** Модулі в порядку меню (ModuleOrderService): від нього — порядок сторінок і модулів в індексі роутів. */
  list(): ModuleManifest[] {
    return this._order.sort([...this._byId.values()]);
  }

  /** Новий порядок меню: лише відомі модулі; індекс роутів перебудовується. */
  async reorder(ids: string[]) {
    this._order.set(ids.filter((id) => this._byId.has(id)));
    this._built = null;
    this._shells.clear();
    this._layouts.clear();
    this.layoutChanged$.next();
    await this._pages();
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
      ...this._pagesContext(module),
      get power() {
        return powerSourceOf(bridge.state);
      },
      setting: <T extends SettingValue>(key: string, ofModule?: string) => this.settingFor((ofModule ? this._find(ofModule) : module).id, key, 'ac') as T,
      settingFor: <T extends SettingValue>(key: string, power?: PowerSourceKey) =>
        this.settingFor(module.id, key, power ?? powerSourceOf(bridge.state)) as T,
      session: () => this._sessionsFor(module.id)?.session(module.id) ?? null,
      sessionSetting: <T extends SettingValue>(key: string, power?: PowerSourceKey) =>
        this.sessionSetting(module.id, key, power ?? powerSourceOf(bridge.state)) as T,
      pauseSession: (source) => this._requireSessions(module.id).pause(module.id, source),
      resumeSession: (source) => this._requireSessions(module.id).resume(module.id, source),
      extendSession: (minutes, source) => this._requireSessions(module.id).extend(module.id, minutes, source),
      missingPermission: (permission) => this._permissions.missing(module.id, permission),
      sendToMac: (command, source) => {
        bridge.sendCommand(command, source);
      },
      status: () => this.status(),
    };
  }

  /** A dict select writes only a static option or a value of the module's current dictionary; other settings pass. */
  private _inDict(module: ModuleManifest, definition: SettingDefinition, value: SettingValue): boolean {
    if (definition.type !== 'select' || !definition.dict) return true;
    if (definition.options.some((option) => optionValue(definition, option) === value)) return true;
    return this._dictOptions(module, definition).some((option) => optionValue(definition, option) === value);
  }

  /** Options of the module's dictionary behind a dict select (`<stateKey>.<name>`); none when it declares no such one. */
  private _dictOptions(module: ModuleManifest, definition: SettingDefinition): UiOption[] {
    if (definition.type !== 'select' || !definition.dict || !module.dicts) return [];
    const prefix = `${stateKeyOf(module)}.`;
    if (!definition.dict.startsWith(prefix)) return [];
    return module.dicts(this.context(module.id)).options?.[definition.dict.slice(prefix.length)] ?? [];
  }

  private _pagesContext(module: ModuleManifest): ModulePagesContext {
    return {
      settingDefinition: (key) => this._definition(module, key),
      settingNode: (key: string, ofModule?: string): UiNode => {
        const owner = ofModule ? this._find(ofModule) : module;
        return buildSettingNode(owner.id, this._definition(owner, key));
      },
      liveChart: (spec) => this._liveCharts.register(stateKeyOf(module), spec),
      liveSummary: (id, compute) => this._liveCharts.registerSummary(stateKeyOf(module), id, compute),
    };
  }

  /** Значення налаштування модуля за замовчуванням для джерела живлення (рядок БД `<key>@battery` для `power: 'both'`). */
  settingFor(moduleId: string, key: string, power: PowerSourceKey): SettingValue {
    const module = this._find(moduleId);
    return this._readSetting(module, this._definition(module, key), power);
  }

  /** Діюче для сесії модуля значення: перевизначення сесії (або чернетки наступної) чи значення за замовчуванням. */
  sessionSetting(moduleId: string, key: string, power: PowerSourceKey): SettingValue {
    const module = this._find(moduleId);
    const definition = this._definition(module, key);
    const override = this._sessionsFor(moduleId)?.override(moduleId, settingDbKey(definition, power));
    return override !== undefined && isValidSettingValue(definition, override) ? override : this._readSetting(module, definition, power);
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
    if (this._built) return this._built;
    const built = this._collect().then((pages) => {
      if (this._built === built) {
        this._pageBanners = scopeBanners(pages);
        this.dataChanged$.next();
      }
      return pages;
    });
    this._built = built;
    return built;
  }

  private _shell(all: UiPage[], scope: UiScope): UiShell {
    const pages = all.filter((page) => isVisibleInScope(page, scope)).map(({ children: _children, ...info }) => info);
    const shell: Omit<UiShell, 'rev'> = {
      app: { title: 'MaControl' },
      modules: this.list().flatMap((module) => {
        const disabled = module.disabled?.(this.context(module.id));
        if (module.navigation === false) return [];
        return [{
          id: module.id,
          title: module.title,
          icon: module.icon,
          permissions: module.permissions,
          ...(disabled ? { disabled } : {}),
          ...(module.disabledBind ? { bind: module.disabledBind } : {}),
          ...(module.parent ? { parent: module.parent } : {}),
        }, ...(module.navigationSections ?? []).map((section) => ({ ...section, parent: module.id, permissions: [] }))];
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
      const own = module.layout ? module.layout(this._pagesContext(module)) : (await module.pages?.(ctx)) ?? [];
      for (const page of own) this._pageOwner.set(page.id, module.id);
      pages.push(...own);
    }
    pages.push(this._settingsPage(), this._settingsAppearancePage());
    assertPageIds(pages);
    pages.forEach(assertTabsPlacement);
    return pages;
  }

  /** Scope-фільтр і нормалізація вузлів сторінки. */
  private _layout(page: UiPage, scope: UiScope): UiPageLayout | null {
    if (!isVisibleInScope(page, scope)) return null;
    return normalizePage({ ...page, children: filterNodesByScope(page.children, scope) });
  }

  /** Namespace-и бота MaControl (модулі з `@Bot`): команди й стартовий екран Telegram. */
  botNamespaces(): BotNamespace[] {
    return this._router.namespaces(MACONTROL_BOT);
  }

  hasBotRootScreen(namespace: string): boolean {
    return this._router.hasRootScreen(MACONTROL_BOT, namespace);
  }

  /** Екран бота модуля з його контекстом; невідомий шлях — головний. */
  async screen(moduleId: string, screen: string, source: ModuleSource, params: Record<string, string> = {}): Promise<BotMenu | null> {
    return this._journaled({ source, type: 'screen', namespace: moduleId, name: screen }, () => this._screen(moduleId, screen, source, params));
  }

  /**
   * Кнопка SDUI, Telegram чи Mac: дія йде в `@BotAction` модуля (namespace = id модуля),
   * налаштування — в SettingsService. Кожен виклик іде в журнал бота з джерелом і проксі (`via.proxy`), якщо він був.
   * `via` цілком бачить і сама дія (`@BotVia`): адмін-дії відмовляють проксі та груповому чату.
   */
  async dispatch(event: UiEvent, source: ModuleSource, via: BotViaInfo = {}): Promise<void> {
    // Звіт клієнта для Debug — не дія власника: у журнал бота не йде, його пише журнал Debug.
    if (event.type === 'action' && event.action.module === DEBUG_MODULE && event.action.name === DEBUG_CLIENT_ACTION) {
      await this._dispatch(event, source, via);
      return;
    }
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
    if (this.settingFor(AGENT_MODULE, AGENT_ENABLED_KEY, 'ac') === false) {
      throw new AppException(API_ERROR_CODES.agentDisabled, 'Агент вимкнено на Mac', HttpStatus.SERVICE_UNAVAILABLE);
    }
  }

  private _botModule(namespace: string): ModuleManifest {
    const contextModule = this.botNamespaces().find((bot) => bot.namespace === namespace)?.contextModule;
    return this._find(contextModule ?? namespace);
  }

  private async _screen(namespace: string, screen: string, source: ModuleSource, params: Record<string, string>): Promise<BotMenu | null> {
    this._assertAgentOn(source);
    const module = this._botModule(namespace);
    return this._router.screen({
      bot: MACONTROL_BOT,
      namespace,
      name: screen,
      params,
      source,
      context: this.context(module.id),
    });
  }

  private async _dispatch(event: UiEvent, source: ModuleSource, via: BotViaInfo): Promise<void> {
    this._assertAgentOn(source);
    // Політика каналів («Безпека»): група команди має бути дозволена в каналі, яким вона прийшла.
    this._security.assert(event, source, via);
    if (event.type === 'action') {
      const { module: moduleId, name, params } = event.action;
      // Одноразові сповіщення — справа сервера, не модуля сторінки: окремого модуля «notices» у меню немає.
      if (moduleId === NOTICES_MODULE) {
        if (name !== 'dismiss' || typeof params?.id !== 'string') throw new AppException(API_ERROR_CODES.invalidCommand, `Unknown action ${moduleId}.${name}`);
        this._notices.dismiss({ notice: params.id });
        return;
      }
      const module = this._botModule(moduleId);
      if (!this._router.hasAction(MACONTROL_BOT, moduleId, name)) {
        throw new AppException(API_ERROR_CODES.invalidCommand, `Unknown action ${moduleId}.${name}`);
      }
      if (event.value?.length) this._applySessionDraft(module, event.value, source);
      await this._router.action({
        bot: MACONTROL_BOT,
        namespace: moduleId,
        name,
        params: params ?? {},
        source,
        via,
        context: this.context(module.id),
      });
      return;
    }

    const { module: moduleId, key } = event.change;
    const module = this._find(moduleId);
    const definition = module.settings.find((item) => item.key === key);
    // Клієнт шле варіант select рядком: числа й `'null'` декодує сервер, у БД і стейт іде готове значення.
    const value = definition ? decodeSettingValue(definition, event.change.value) : null;
    if (!definition || !isValidSettingValue(definition, value) || !this._inDict(module, definition, value)) {
      throw new AppException(API_ERROR_CODES.invalidCommand, `Invalid setting ${moduleId}.${key}`);
    }
    // Налаштування SwiftUI міняють лише Mac і Telegram, не Web UI — ні напряму, ні через проксі.
    if (definition.scope === 'mac' && source === 'web') {
      throw new AppException(API_ERROR_CODES.invalidCommand, `Setting ${moduleId}.${key} is Mac-only`);
    }
    const power = this._changePower(definition, event.change);
    if (event.change.target === 'session') {
      // Перевизначення лише для сесії: значення за замовчуванням не міняється, клієнти отримують його стейтом.
      const refused = this._requireSessions(moduleId).writeOverride({ module: moduleId, key: settingDbKey(definition, power), value });
      if (refused) throw new AppException(API_ERROR_CODES.invalidCommand, refused);
      this.overrideChanged$.next();
      return;
    }
    const rejected = module.rejectSetting?.(key, value, this.context(moduleId));
    if (rejected) throw new AppException(API_ERROR_CODES.invalidCommand, rejected);
    this._settings.set(moduleId, settingDbKey(definition, power), value);
    this.settingChanged$.next({ module: moduleId, key, value, ...(definition.power === 'both' ? { power } : {}) });
    await module.onSettingChanged?.(key, value, this.context(moduleId));
  }

  /** Варіант живлення зміни: `current` — поточне джерело, без поля — від мережі (для `power: 'both'`). */
  private _changePower(definition: SettingDefinition, change: UiSettingChange): PowerVariant {
    if (definition.power !== 'both') return 'ac';
    return change.power === 'current' ? powerSourceOf(this._bridge.state) : (change.power ?? 'ac');
  }

  /**
   * Чернетка сесії з «Старт» / «Продовжити» (`UiEvent.value`): клієнт до старту нічого не пише. Спершу перевіряємо
   * все (модуль дії, `target: 'session'`, значення за визначенням, Mac-only), потім пишемо в сесію; щось не так —
   * дія не йде, нічого не записано.
   */
  private _applySessionDraft(module: ModuleManifest, draft: UiSettingChange[], source: ModuleSource): void {
    const writes = draft.map((change) => {
      const definition = change.module === module.id && change.target === 'session' ? module.settings.find((item) => item.key === change.key) : undefined;
      const value = definition ? decodeSettingValue(definition, change.value) : null;
      if (!definition || !isValidSettingValue(definition, value) || !this._inDict(module, definition, value)) {
        throw new AppException(API_ERROR_CODES.invalidCommand, `Invalid session setting ${change.module}.${change.key}`);
      }
      if (definition.scope === 'mac' && source === 'web') {
        throw new AppException(API_ERROR_CODES.invalidCommand, `Setting ${change.module}.${change.key} is Mac-only`);
      }
      return { module: module.id, key: settingDbKey(definition, this._changePower(definition, change)), value };
    });
    const sessions = this._requireSessions(module.id);
    for (const write of writes) {
      const refused = sessions.writeOverride(write);
      if (refused) throw new AppException(API_ERROR_CODES.invalidCommand, refused);
    }
    this.overrideChanged$.next();
  }

  guardSnapshot(): GuardSnapshot {
    const changes = [...this._byId.values()].flatMap((module) => module.guardChanges ?? []);
    const timeouts: Record<string, number> = {};
    for (const { timeout } of changes) {
      if (!timeout) continue;
      const separator = timeout.indexOf('.');
      const module = this._byId.get(timeout.slice(0, separator));
      const key = timeout.slice(separator + 1);
      const value = module?.settings.some((setting) => setting.key === key) ? this.settingFor(module.id, key, 'ac') : undefined;
      const minutes = changeTimeout(value);
      if (minutes !== undefined) timeouts[timeout] = minutes;
    }
    return {
      changes,
      timeout: guardTimeout(this._guardTimeoutValue()) ?? GUARD_SETTINGS.timeout.default,
      timeouts,
    };
  }

  private _guardTimeoutValue(): SettingValue | undefined {
    return this._byId.has(GUARD_MODULE) ? this.settingFor(GUARD_MODULE, 'timeout', 'ac') : undefined;
  }

  private _sessionsFor(moduleId: string): ModuleSessionsPort | null {
    if (!this._config.standalone) return null;
    const sessions = this._moduleRef.get<ModuleSessionsPort>(MODULE_SESSIONS, { strict: false });
    return sessions.modules.includes(moduleId) ? sessions : null;
  }

  private _requireSessions(moduleId: string): ModuleSessionsPort {
    const port = this._sessionsFor(moduleId);
    if (!port) throw new AppException(API_ERROR_CODES.invalidCommand, `Сесії модуля ${moduleId} веде не сервер: пауза і налаштування сесії недоступні`);
    return port;
  }

  private _find(moduleId: string): ModuleManifest {
    const module = this._byId.get(moduleId);
    if (!module) throw new AppException(API_ERROR_CODES.invalidCommand, `Unknown module ${moduleId}`);
    return module;
  }

  /** Визначення за ключем-шляхом. */
  private _definition(module: ModuleManifest, key: string): SettingDefinition {
    const definition = module.settings.find((item) => item.key === key);
    if (!definition) throw new Error(`Unknown setting ${module.id}.${key}`);
    return definition;
  }

  /**
   * Збережене значення або default. Значення від акумулятора, якого ще не задали, — те, що від мережі: до розділення
   * за живленням одне значення діяло на обидва.
   */
  private _readSetting(module: ModuleManifest, definition: SettingDefinition, power: PowerVariant): SettingValue {
    const stored = this._settings.get(module.id, settingDbKey(definition, power));
    if (power === 'battery' && definition.power === 'both') {
      return stored !== undefined && isValidSettingValue(definition, stored) ? stored : this._readSetting(module, definition, 'ac');
    }
    return resolveSettingValue(definition, stored);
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
      if (items.length > 0) children.push({ id: `module.${module.id}`, type: 'section', title: module.title, children: items });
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
        const section = shared.get(id) ?? { id: `section.${id}`, type: 'section', title, children: [] };
        section.children.push(node);
        shared.set(id, section);
      }
      if (own.length === 0) continue;
      sections.push({ id: `module.${module.id}`, type: 'section', title: module.title, children: own });
    }
    sections.unshift(...shared.values());
    const children: UiNode[] =
      sections.length > 0 ? sections : [{ id: 'empty', type: 'text', text: 'Загальних налаштувань поки немає' }];
    return {
      id: SETTINGS_PAGE_ID,
      module: 'host',
      title: 'Налаштування',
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
