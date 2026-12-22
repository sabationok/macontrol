import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Subscription, type Observable } from 'rxjs';
import type { UiDataQuery, UiPage } from '@macontrol/contracts';
import { DataStaleEvent } from '../../common/events/data-stale.event';
import { ModuleEventsService } from '../../common/events/module-events.service';
import { SettingsService } from '../../settings/settings.service';
import { UiModuleView } from '../declarations';
import { dataPart } from '../helpers/data-part';
import { settingNumber } from '../helpers/setting-codec';
import type { ModuleContext, ModulePagesContext, StatusFields } from '../types/module-manifest';
import { KEEPERS_MODULE } from './constants/keepers';
import { KEEPERS_DATA, keepersDataSource, type KeepersDataName } from './constants/keepers-data';
import { KEEPERS_MAX_HOLD_KEY, KEEPERS_NEW_ASSERTION_KEY, KEEPERS_NEW_REQUEST_KEY, KEEPERS_SETTINGS } from './constants/keepers-settings';
import type { KeepersPolicyDto } from './dto/keepers-policy.dto';
import { keepersAppsParts, type KeepersAppsViewData } from './helpers/keepers-apps-live';
import { keepersLive, keepersOthersParts } from './helpers/keepers-live';
import { keepersPolicy } from './helpers/keepers-policy';
import { keepersRulesParts } from './helpers/keepers-rules-live';
import { keepersSummary } from './helpers/keepers-summary';
import { KeepersDataSource, KeepersStatus, KeepersUiModule } from './keepers.decorators';
import { KeepersService } from './keepers.service';
import { buildKeepersLayout } from './pages';
import { KeeperRequestsService } from './services/keeper-requests.service';
import { KeeperRulesService } from './services/keeper-rules.service';
import { KeepersCountedService } from './services/keepers-counted.service';
import type { KeeperRuleValue } from './types/keeper-rule.types';

/**
 * Модуль «Keepers»: хто зараз тримає Mac без сну — Awake, Sleeper і сторонні процеси з утримань macOS (Claude,
 * браузер з відео), запити програм через MaControl і правила, на кого зважати. З самими програмами і macOS нічого
 * не робить: «Заборонити» — лише рішення MaControl.
 */
@KeepersUiModule({
  title: 'Keepers',
  description: 'Хто тримає Mac без сну: сесії MaControl і сторонні програми. Запити програм через MaControl і правила, на кого зважати.',
  icon: { symbol: 'hand.raised.fill', tone: 'orange' },
})
@Injectable()
export class KeepersView extends UiModuleView implements OnModuleInit, OnModuleDestroy {
  private readonly _subscription = new Subscription();
  override readonly liveChanged$: Observable<void>;

  constructor(
    private readonly _keepers: KeepersService,
    private readonly _counted: KeepersCountedService,
    private readonly _rules: KeeperRulesService,
    private readonly _requests: KeeperRequestsService,
    private readonly _settings: SettingsService,
    private readonly _events: ModuleEventsService,
  ) {
    super();
    this.liveChanged$ = this._keepers.changed$;
  }

  /** /status → `keepers`: чи Mac хтось тримає, хто саме і чи стоїть Sleeper. Заборонених не рахує. */
  // TODO(cleanup): the status sits on the view, it reads four services and none of them owns the module's summary.
  @KeepersStatus()
  status(ctx: ModuleContext): StatusFields {
    const names = keepersSummary(ctx.mac, this._counted.counted(keepersPolicy(ctx)));
    return { held: names.length > 0, by: names.length > 0 ? names.join(', ') : null, sleeper: Boolean(ctx.mac?.sleepAt) };
  }

  override layout(ctx: ModulePagesContext): UiPage[] {
    return buildKeepersLayout(ctx);
  }

  /** `keepers.view.*`: лише стан «Keepers» (хто тримає, статуси сесій); списки й лічильники секцій — у джерелах `data`. */
  override view(ctx: ModuleContext): Record<string, unknown> {
    return keepersLive(ctx.mac, this._counted.counted(keepersPolicy(ctx)));
  }


  /** Рядки «Інші процеси»: джерело даних, не стейт. */
  @KeepersDataSource(KEEPERS_DATA.others)
  others(query: UiDataQuery) {
    return dataPart(keepersOthersParts(this._counted.others()), query);
  }

  /** Вузли сторінки «Програми» (за `query.part`). */
  @KeepersDataSource(KEEPERS_DATA.apps)
  apps(query: UiDataQuery) {
    return dataPart(keepersAppsParts(this._appsData()), query);
  }

  /** Вузли сторінки «Правила» (за `query.part`). */
  @KeepersDataSource(KEEPERS_DATA.rules)
  rules(query: UiDataQuery) {
    return dataPart(keepersRulesParts(this._rules.list()), query);
  }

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
  override onSettingChanged() {
    this._events.publish(DataStaleEvent.type, new DataStaleEvent(keepersDataSource(KEEPERS_DATA.apps)));
  }
}
