import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import type { Subscription } from 'rxjs';
import type { UiNode, UiPage } from '@macontrol/contracts';
import { DataStaleEvent } from '../../common/events/data-stale.event';
import { ModuleEventsService } from '../../common/events/module-events.service';
import { SleepTimersService } from '../../sleep-timers/sleep-timers.service';
import { UiModuleView } from '../declarations';
import { sessionCardLive, sessionPlan } from '../helpers/session-card';
import { appSessionState, serverSessionState } from '../helpers/state-tree';
import { ModulesService } from '../modules.service';
import type { ModuleContext } from '../types/module-manifest';
import { SLEEP_DATA, sleepDataSource } from './constants/sleep-data';
import { SLEEP_CHANGES } from './constants/sleep-guard-changes';
import { SLEEP_QUERY_LIMIT } from './constants/sleep-limits';
import { SLEEP_NOTIFICATIONS } from './constants/sleep-notifications';
import { SLEEP_SETTINGS } from './constants/sleep-settings';
import { sleepDockMenu } from './helpers/sleep-dock-menu';
import { sleepStatus } from './helpers/sleep-status';
import { buildHistoryPage, sleepHistoryLive } from './pages/history-page';
import { buildSleepSettingsPage } from './pages/settings-page';
import { buildSleepTrackingPage } from './pages/tracking-page';
import { buildTimerPage } from './pages/timer-page';
import { SLEEP_ID, SleepDataSource, SleepGuardChanges, SleepNotifications, SleepSettings, SleepStatus, SleepUiModule } from './sleep.decorators';

/**
 * Модуль «Sleeper»: окрема сесія, як Awake. Рахує і присипляє Mac сама Mac-аппка,
 * вона ж закриває сесію Awake при старті таймера (і навпаки). Агент пише історію і шле сповіщення.
 */
// TODO(cleanup): settings, guard changes and notifications sit on the view, the module has no service of its own.
@SleepSettings(SLEEP_SETTINGS)
@SleepNotifications(SLEEP_NOTIFICATIONS)
@SleepGuardChanges(Object.values(SLEEP_CHANGES))
@SleepUiModule({ title: 'Sleeper', icon: { symbol: 'moon.zzz.fill', tone: 'indigo' } })
@Injectable()
export class SleepView extends UiModuleView implements OnModuleInit, OnModuleDestroy {
  private _stale?: Subscription;

  constructor(
    private readonly _timers: SleepTimersService,
    private readonly _moduleRef: ModuleRef,
    private readonly _events: ModuleEventsService,
  ) {
    super();
  }

  /** Новий чи закритий таймер: джерело змінилось. */
  onModuleInit() {
    this._stale = this._timers.changed$.subscribe(() => this._events.publish(DataStaleEvent.type, new DataStaleEvent(sleepDataSource(SLEEP_DATA.history))));
  }

  onModuleDestroy() {
    this._stale?.unsubscribe();
  }

  /** Історія таймерів — джерело `sleep.history`: вузол сторінки просить її сам, у стейті її немає. */
  @SleepDataSource(SLEEP_DATA.history)
  history() {
    return { items: sleepHistoryLive(this._recent()) };
  }

  /** `sleep.session`: таймер веде сервер (через реєстр), інакше стара аппка — з стану Mac. */
  override getSession(ctx: ModuleContext) {
    const server = this._moduleRef.get(ModulesService, { strict: false }).serverSession(SLEEP_ID);
    if (server !== undefined) return server && serverSessionState(server, 'sleepAt');
    return ctx.mac?.sleepAt ? appSessionState(ctx.mac.sleepStartedAt ?? ctx.mac.sleepAt, ctx.mac.sleepAt, 'sleepAt') : null;
  }

  // TODO(cleanup): the status sits on the view, the module has no service of its own.
  @SleepStatus()
  status(ctx: ModuleContext) {
    return sleepStatus(ctx.mac);
  }

  override pages(ctx: ModuleContext): UiPage[] {
    return [buildTimerPage(ctx), buildSleepSettingsPage(ctx), buildSleepTrackingPage(ctx, () => this._recent()), buildHistoryPage()];
  }

  private _recent() {
    return this._timers.findMany({ pagination: { limit: SLEEP_QUERY_LIMIT } });
  }

  /** Картка таймера: яку показати і що запустить «Старт» (`sleep.view.card` / `.plan`). */
  override view(ctx: ModuleContext): Record<string, unknown> {
    const plan = sessionPlan(ctx, () => ctx.sessionSetting<number>('minutes') * 60);
    return {
      ...sessionCardLive(ctx.mac !== null, ctx.session() !== null || Boolean(ctx.mac?.sleepAt), plan, null),
    };
  }

  override dockMenu(ctx: ModuleContext): UiNode[] {
    return sleepDockMenu(ctx);
  }
}
