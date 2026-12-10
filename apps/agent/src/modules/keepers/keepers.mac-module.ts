import { Injectable } from '@nestjs/common';
import type { LiveValue, UiPage } from '@macontrol/contracts';
import type { Observable } from 'rxjs';
import type { MacModule, ModuleContext, StatusFields } from '../types/mac-module';
import { KEEPERS_MODULE } from './constants/keepers';
import { KEEPERS_NOTIFICATIONS } from './constants/keepers-notifications';
import { KEEPERS_SETTINGS } from './constants/keepers-settings';
import { keepersLive } from './helpers/keepers-live';
import { keepersPolicy } from './helpers/keepers-policy';
import { keepersSummary } from './helpers/keepers-summary';
import { KeepersService } from './keepers.service';
import { buildKeepersAppsPage, keepersAppsLive } from './pages/keepers-apps-page';
import { buildKeepersPage } from './pages/keepers-page';
import { buildKeepersRulesPage, keepersRulesLive } from './pages/keepers-rules-page';
import { KeeperRequestsService } from './services/keeper-requests.service';
import { KeeperRulesService } from './services/keeper-rules.service';
import { KeepersCountedService } from './services/keepers-counted.service';

/**
 * Модуль «Keepers»: хто зараз тримає Mac без сну — Awake, Sleeper і сторонні процеси з утримань macOS (Claude,
 * браузер з відео), запити програм через MaControl і правила, на кого зважати. З самими програмами і macOS нічого
 * не робить: «Заборонити» — лише рішення MaControl.
 */
@Injectable()
export class KeepersMacModule implements MacModule {
  readonly id = KEEPERS_MODULE;
  readonly title = 'Keepers';
  readonly description = 'Хто тримає Mac без сну: сесії MaControl і сторонні програми. Запити програм через MaControl і правила, на кого зважати.';
  readonly icon = { symbol: 'hand.raised.fill', tone: 'orange' } as const;
  // `pmset -g assertions` читається без прав.
  readonly permissions: MacModule['permissions'] = [];
  readonly settings = KEEPERS_SETTINGS;
  readonly notifications = KEEPERS_NOTIFICATIONS;

  constructor(
    private readonly _keepers: KeepersService,
    private readonly _counted: KeepersCountedService,
    private readonly _rules: KeeperRulesService,
    private readonly _requests: KeeperRequestsService,
  ) {}

  /** /status → `keepers`: чи Mac хтось тримає, хто саме і чи стоїть Sleeper. Заборонених не рахує. */
  status(ctx: ModuleContext): StatusFields {
    const names = keepersSummary(ctx.mac, this._counted.counted(keepersPolicy(ctx)));
    return { held: names.length > 0, by: names.length > 0 ? names.join(', ') : null, sleeper: Boolean(ctx.mac?.sleepAt) };
  }

  pages(ctx: ModuleContext): UiPage[] {
    return [buildKeepersPage(), buildKeepersAppsPage(), buildKeepersRulesPage(ctx)];
  }

  /** `live.keepers.*`: «Keepers», «Програми» (`apps`) і «Правила» (`rules`) — усе, що міняється під час роботи. */
  live(ctx: ModuleContext): Record<string, LiveValue> {
    const policy = keepersPolicy(ctx);
    const countedKeepers = this._counted.counted(policy);
    const counted = new Set(countedKeepers.map((keeper) => keeper.id));
    const others = this._counted.others();
    const apps = keepersAppsLive({
      policy,
      pending: this._requests.pending(),
      holding: others.map((keeper) => ({ keeper, counted: counted.has(keeper.id) })),
      allowed: this._rules.allowed(),
      holds: this._requests.holds(),
      recent: this._requests.recent(),
    });
    return { ...keepersLive(ctx.mac, others, countedKeepers), apps, rules: keepersRulesLive(this._rules.list()) };
  }

  get liveChanged$(): Observable<void> {
    return this._keepers.changed$;
  }
}
