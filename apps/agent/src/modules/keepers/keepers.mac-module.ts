import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Subscription, type Observable } from 'rxjs';
import { DataStaleEvent } from '../../common/events/data-stale.event';
import { ModuleEventsService } from '../../common/events/module-events.service';
import { SettingsService } from '../../settings/settings.service';
import { dataPart } from '../helpers/data-part';
import { settingNumber } from '../helpers/setting-codec';
import type { KeepersPolicyDto } from './dto/keepers-policy.dto';
import type { KeeperRuleValue } from './types/keeper-rule.types';
import { KEEPERS_DATA, keepersDataSource, type KeepersDataName } from './constants/keepers-data';
import type { ModuleDataSource } from '../types/module-data';
import type { ModuleManifest, ModuleContext, StatusFields } from '../types/module-manifest';
import { KEEPERS_MODULE } from './constants/keepers';
import { KEEPERS_NOTIFICATIONS } from './constants/keepers-notifications';
import { KEEPERS_MAX_HOLD_KEY, KEEPERS_NEW_ASSERTION_KEY, KEEPERS_NEW_REQUEST_KEY, KEEPERS_SETTINGS } from './constants/keepers-settings';
import { keepersLive, keepersOthersParts } from './helpers/keepers-live';
import { keepersPolicy } from './helpers/keepers-policy';
import { keepersSummary } from './helpers/keepers-summary';
import { KeepersService } from './keepers.service';
import { keepersAppsParts, type KeepersAppsViewData } from './helpers/keepers-apps-live';
import { keepersRulesParts } from './helpers/keepers-rules-live';
import { KeeperRequestsService } from './services/keeper-requests.service';
import { KeeperRulesService } from './services/keeper-rules.service';
import { KeepersCountedService } from './services/keepers-counted.service';
import { buildKeepersLayout } from './pages';

/**
 * Модуль «Keepers»: хто зараз тримає Mac без сну — Awake, Sleeper і сторонні процеси з утримань macOS (Claude,
 * браузер з відео), запити програм через MaControl і правила, на кого зважати. З самими програмами і macOS нічого
 * не робить: «Заборонити» — лише рішення MaControl.
 */
@Injectable()
export class KeepersMacModule implements ModuleManifest, OnModuleInit, OnModuleDestroy {
  private readonly _subscription = new Subscription();
  readonly id = KEEPERS_MODULE;
  readonly title = 'Keepers';
  readonly description = 'Хто тримає Mac без сну: сесії MaControl і сторонні програми. Запити програм через MaControl і правила, на кого зважати.';
  readonly icon = { symbol: 'hand.raised.fill', tone: 'orange' } as const;
  // `pmset -g assertions` читається без прав.
  readonly permissions: ModuleManifest['permissions'] = [];
  readonly settings = KEEPERS_SETTINGS;
  readonly notifications = KEEPERS_NOTIFICATIONS;

  constructor(
    private readonly _keepers: KeepersService,
    private readonly _counted: KeepersCountedService,
    private readonly _rules: KeeperRulesService,
    private readonly _requests: KeeperRequestsService,
    private readonly _settings: SettingsService,
    private readonly _events: ModuleEventsService,
  ) {}

  /** /status → `keepers`: чи Mac хтось тримає, хто саме і чи стоїть Sleeper. Заборонених не рахує. */
  status(ctx: ModuleContext): StatusFields {
    const names = keepersSummary(ctx.mac, this._counted.counted(keepersPolicy(ctx)));
    return { held: names.length > 0, by: names.length > 0 ? names.join(', ') : null, sleeper: Boolean(ctx.mac?.sleepAt) };
  }

  readonly layout = buildKeepersLayout;

  /** `keepers.view.*`: лише стан «Keepers» (хто тримає, статуси сесій); списки й лічильники секцій — у джерелах `data`. */
  view(ctx: ModuleContext): Record<string, unknown> {
    return keepersLive(ctx.mac, this._counted.counted(keepersPolicy(ctx)));
  }

  get liveChanged$(): Observable<void> {
    return this._keepers.changed$;
  }

  /** Джерела даних: рядки «Інші процеси», вузли сторінки «Програми» (за `query.part`) і «Правила». Не стейт. */
  readonly data: ModuleDataSource[] = [
    { name: KEEPERS_DATA.others, scope: 'all', build: (query) => dataPart(keepersOthersParts(this._counted.others()), query) },
    { name: KEEPERS_DATA.apps, scope: 'all', build: (query) => dataPart(keepersAppsParts(this._appsData()), query) },
    { name: KEEPERS_DATA.rules, scope: 'all', build: (query) => dataPart(keepersRulesParts(this._rules.list()), query) },
  ];

  onModuleInit() {
    const stale = (name: KeepersDataName) => this._events.publish(DataStaleEvent.type, new DataStaleEvent(keepersDataSource(name)));
    this._subscription.add(this._keepers.changed$.subscribe(() => { stale(KEEPERS_DATA.others); stale(KEEPERS_DATA.apps); }));
    this._subscription.add(this._rules.changed$.subscribe(() => { stale(KEEPERS_DATA.apps); stale(KEEPERS_DATA.rules); }));
    this._subscription.add(this._requests.changed$.subscribe(() => stale(KEEPERS_DATA.apps)));
  }

  onModuleDestroy() {
    this._subscription.unsubscribe();
  }

  /** «Нові програми» з налаштувань: джерела рахуються без `ctx`, тож читаємо збережене або типове. */
  private _policy(): KeepersPolicyDto {
    const read = (key: string) => {
      const stored = this._settings.get(KEEPERS_MODULE, key);
      return stored !== undefined ? stored : KEEPERS_SETTINGS.find((setting) => setting.key === key)?.default;
    };
    return {
      newRequest: read(KEEPERS_NEW_REQUEST_KEY) as KeeperRuleValue,
      newAssertion: read(KEEPERS_NEW_ASSERTION_KEY) as KeeperRuleValue,
      maxHoldMinutes: settingNumber(read(KEEPERS_MAX_HOLD_KEY)) ?? 0,
    };
  }

  private _appsData(): KeepersAppsViewData {
    const policy = this._policy();
    const counted = new Set(this._counted.counted(policy).map((keeper) => keeper.id));
    return {
      policy,
      pending: this._requests.pending(),
      holding: this._counted.others().map((keeper) => ({ keeper, counted: counted.has(keeper.id) })),
      allowed: this._rules.allowed(),
      holds: this._requests.holds(),
      recent: this._requests.recent(),
    };
  }

  /** Налаштування «Нові програми» міняють підписи карток «З дозволом». */
  onSettingChanged() {
    this._events.publish(DataStaleEvent.type, new DataStaleEvent(keepersDataSource(KEEPERS_DATA.apps)));
  }
}
