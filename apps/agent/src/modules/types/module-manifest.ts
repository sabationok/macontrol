import type { AgentProxy } from '../../transports';
import type { CommandRequest, GuardChange, MacPermission, MacState, SettingDefinition, SettingValue, UiChart, UiMenuItem, UiNode, UiOption, UiPage } from '@macontrol/contracts';
import type { Observable } from 'rxjs';
import type { TelegramNotificationSource } from '../../telegram/notifications';
import type { PowerSourceKey } from '../helpers/setting-power';
import type { LiveChartSpec } from './live-chart.types';
import type { ModuleSessionView } from './module-sessions-port';
import type { ModuleMessaging } from './module-messaging';
import type { ModuleDataSource } from './module-data';
import type { ModuleSource } from './module-source';
import type { UiModuleStats } from './ui-module-stats';

/** Статичні визначення та прив’язки для збирання сторінок. */
export interface ModulePagesContext {
  /** Визначення налаштування цього модуля за ключем (ключ — шлях через крапку). */
  settingDefinition(key: string): SettingDefinition;
  /**
   * Готовий вузол switch/select налаштування (значення клієнт бере зі стейту), щоб поставити його на свою сторінку.
   * `ofModule` — налаштування іншого модуля (напр. перемикач webhooxy на сторінці Агента); зміна йде власнику.
   */
  settingNode(key: string, ofModule?: string): UiNode;
  /**
   * Вузол графіка статистики за період без точок: точки — у стейті `<модуль>.charts.<вузол>` (LiveChartsService
   * рахує їх раз на тік). id вузла має бути унікальним у модулі.
   */
  liveChart(spec: LiveChartSpec): UiChart;
  /**
   * Значення, що рахуються з точок графіків (суми «Підсумку»): раз на тік разом з точками, у стейті
   * `<модуль>.view.summary.<id>`. Повертає цей шлях. id має бути унікальним у модулі.
   */
  liveSummary(id: string, compute: () => Record<string, unknown>): `${string}.view.summary.${string}`;
}

/**
 * Що модуль отримує від хоста. Модуль не лізе в SQLite, stdin чи Upstash напряму:
 * лише через ці методи.
 */
export interface ModuleContext extends ModulePagesContext {
  /** Останній стан від Mac-аппки або null, якщо Mac мовчить. */
  mac: MacState | null;
  /** Поточне джерело живлення Mac (офлайн — від мережі): для налаштувань з `power`. */
  power: PowerSourceKey;
  /** Значення налаштування цього модуля (вже з default); `ofModule` — іншого (напр. вибір шляху на Огляді Агента). */
  setting<T extends SettingValue>(key: string, ofModule?: string): T;
  /** Значення за замовчуванням для джерела живлення (без нього — поточного): рядок БД `<key>@battery` для `power: 'both'`. */
  settingFor<T extends SettingValue>(key: string, power?: PowerSourceKey): T;
  /** Сесія цього модуля (Awake, Sleeper); null — немає або сесії веде не сервер. */
  session(): ModuleSessionView | null;
  /**
   * Діюче для сесії значення для джерела (без нього — поточного): перевизначення сесії, без сесії — чернетки
   * наступної, інакше значення за замовчуванням.
   */
  sessionSetting<T extends SettingValue>(key: string, power?: PowerSourceKey): T;
  /** Пауза, продовження і зміна часу сесії модуля; сесії веде не сервер — помилка. */
  pauseSession(source: ModuleSource): Promise<void>;
  resumeSession(source: ModuleSource): Promise<void>;
  extendSession(minutes: number, source: ModuleSource): Promise<void>;
  /**
   * Чому цей модуль зараз не може користуватись системним дозволом: не видано в системі або вимкнено модулю
   * на сторінці «Дозволи». null — дозвіл є. Модуль показує причину на своїй сторінці.
   */
  missingPermission(permission: MacPermission): string | null;
  /** Команда для Mac-аппки (сон, блокування, екран). */
  sendToMac(command: CommandRequest, source: ModuleSource): void;
  /** Спільний стан для /status: кожен модуль під своїм id, у порядку модулів. */
  status(): ModulesStatus;
}

/** Поля модуля в /status. Поля з null не потрапляють у вивід. */
export type StatusFields = Record<string, string | number | boolean | null>;

/** /status: `{ <id модуля>: його поля }`. Модуля, якому нема що писати, тут немає. */
export type ModulesStatus = Record<string, StatusFields>;

export interface ModuleDictionaries {
  options?: Record<string, UiOption[]>;
  actions?: Record<string, UiMenuItem[]>;
}

/**
 * Плагін MaControl: сторінки, налаштування і стан. Дії та екрани бота — окремий клас `@Bot(MACONTROL_BOT, { namespace: id })`.
 */
export interface ModuleManifest {
  id: string;
  title: string;
  icon: { symbol: string; tone: import('@macontrol/contracts').UiTone };
  /**
   * Гілка модуля в AppState, якщо вона не збігається з `id` (модуль `system` → гілка `mac`). Усі шляхи стейту модуля
   * (`<stateKey>.settings…`, `.charts…`) беруть її, а не `id`; БД, дії й налаштування лишаються за `id`.
   */
  stateKey?: string;
  /** Модуль-провайдер, під яким сторінки цього модуля стоять у меню (`UiModuleInfo.parent`). */
  parent?: string;
  /** Внутрішній модуль, чиї сторінки належать іншому розділу навігації. */
  navigation?: false;
  /** Додаткові розділи навігації цього модуля. */
  navigationSections?: { id: string; title: string; icon: ModuleManifest['icon'] }[];
  /** Одне-два речення для користувача: що робить модуль. Поки що лише в маніфесті, в UI не йде. */
  description?: string;
  /** Системні дозволи Mac, які модуль просить. Mac показує їх окремо по модулях і дає лише дозволені. */
  permissions: MacPermission[];
  /** Налаштування, які хост покаже в «Налаштуваннях» і збереже як `<id>.<key>`. */
  settings: SettingDefinition[];
  /** Зміни macOS з поверненням до defaults, які виконує Guard. */
  guardChanges?: GuardChange[];
  /** Проксі, які модуль надає транспорту. */
  proxies?: readonly Omit<AgentProxy, 'id'>[];
  /** Події, команди й тема, які модуль пропонує каналам повідомлень. */
  messaging?: ModuleMessaging;
  /** @deprecated TODO(cleanup): remove when every module declares messaging. */
  notifications?: TelegramNotificationSource | readonly TelegramNotificationSource[];
  /** Декларація статистики для UI: сторінка, графіки, ключі namespace-ів, фільтри. Запис — у сервісах модуля. */
  stats?: UiModuleStats;
  /**
   * Сторінки модуля (вкладені вузли). Викликається РАЗ на старті сервера, як збирання OpenAPI: з них індекс роутів і
   * таблиці сторінок, і далі вони не перезбираються. Тому тут лише структура — жодних значень з даних, налаштувань,
   * стану Mac чи годинника. Усе, що від них залежить (назва, статус, рядки списку, disabled, підказка, точки графіка),
   * — у `live` / `dicts` / `charts` через `bind` / `show` / `dict`. Запис (мережа, програма) — одна сторінка-шаблон з
   * `params` і `{ключ}` у шляхах, не сторінка на запис.
   */
  layout?: (ctx: ModulePagesContext) => UiPage[];
  /** @deprecated TODO(cleanup): removed when the last module moves to layout (spec Крок 6). */
  pages?(ctx: ModuleContext): UiPage[] | Promise<UiPage[]>;
  /**
   * Швидко змінні сирі значення модуля для `<m>.live` (число, прапорець), які вузли беруть через `bind`. Рахуються щоразу,
   * коли стейт перезбирається (стан Mac, налаштування) і коли `liveChanged$` модуля каже, що змінилось його джерело.
   */
  live?(ctx: ModuleContext): Record<string, unknown>;
  /**
   * Джерела даних за запитом (графіки, списки, журнали): вузол сторінки несе `data: { source: '<m>.<name>', query }`, клієнт
   * просить значення сам. Лише декларація; `DataRegistryService` збирає їх з `MODULE_MANIFESTS`. Змінились дані —
   * модуль публікує `DataStaleEvent` (`ModuleEventsService`), нікого не викликаючи напряму.
   */
  data?: ModuleDataSource[];
  /** Дані бота цього модуля для гілки `<m>.bot`. */
  botState?(): Record<string, unknown>;
  /**
   * Тексти, мітки, тони й похідні значення, які сервер готує вузлам, для `<m>.view` (`bind` / `show` бере їх звідти).
   * Рахується разом із `live`. Списки, історії, журнали й ряди чисел сюди не йдуть: вони — джерела `data`, які вузол вантажить сам.
   */
  view?(ctx: ModuleContext): Record<string, unknown>;
  /**
   * Довідники модуля для AppState (`<m>.options` / `<m>.actions`) під ID `<модуль>.<назва>`: варіанти селектів і
   * дії меню, на які сторінки посилаються через `dict`, а доступні зараз ID лежать у `live`. Розмітка від них не залежить.
   */
  dicts?(ctx: ModuleContext): ModuleDictionaries;
  /**
   * Поточна сесія модуля для `<m>.session` (скіл `sdui`; spec «Правила», п. 8): готова форма стану з фазою й часом
   * кінця; `null` — сесії немає; `undefined` — сесії модуля веде не сервер. Збирач стейту лише кладе її в гілку і
   * додає `settings` (чинні значення). Модуль без сесій методу не має.
   */
  getSession?(ctx: ModuleContext): import('@macontrol/contracts').SessionStateOf<object> | null | undefined;
  /** Власне джерело живих значень змінилось (напр. список утримувачів): стейт перезбирається. */
  liveChanged$?: Observable<void>;
  /**
   * Пункти модуля в меню Dock Mac-аппки (сторінка `dock`, секція з назвою модуля): `timer` / `row` — рядки стану,
   * `buttons` — дії. Що видно, перемикає `show` / `bind` за AppState, щоб старт і стоп не міняли layout. Порожньо або
   * без методу — секції немає.
   */
  dockMenu?(ctx: ModuleContext): UiNode[];
  /**
   * Модуль вимкнений конфігом агента (не даними): причина для сірого пункту меню; null — працює. Читається раз на
   * старті, сторінок тоді немає. Вимкнення від налаштування чи даних — `disabledBind`.
   */
  disabled?(ctx: ModuleContext): string | null;
  /** `disabled` пункту меню зі стейту (`{ props: { disabled: '<модуль>.view.disabled' } }`): рядок — чому, null — працює. */
  disabledBind?: import('@macontrol/contracts').UiPropsBind;
  /** Поля модуля в /status під ключем його id. null або без значень — ключа немає. */
  status?(ctx: ModuleContext): StatusFields | null;
  /** Перевірка перед збереженням: причина відмови (напр. вибрано вимкнений шлях) або null. */
  rejectSetting?(key: string, value: SettingValue, ctx: ModuleContext): string | null;
  /** Налаштування змінилось (вже збережене). Напр. Awake пересилає його в Mac-аппку. */
  onSettingChanged?(key: string, value: SettingValue, ctx: ModuleContext): void | Promise<void>;
}

/** Список модулів: { provide: MODULE_MANIFESTS, useFactory: (...m) => m, inject: [ModuleDeclarationsService, …] } у ModulesModule (модулі оголошуються ролями: @UiModule). */
export const MODULE_MANIFESTS = Symbol('MODULE_MANIFESTS');
