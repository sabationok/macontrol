import { SLEEP_NOTIFICATIONS } from './constants/sleep-notifications';
import type { Subscription } from 'rxjs';
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { ModulesService } from '../modules.service';
import { appSessionState, serverSessionState } from '../helpers/state-tree';
import type { UiNode, UiPage } from '@macontrol/contracts';
import { DataStaleEvent } from '../../common/events/data-stale.event';
import { ModuleEventsService } from '../../common/events/module-events.service';
import type { ModuleDataSource } from '../types/module-data';
import { SLEEP_DATA, sleepDataSource } from './constants/sleep-data';
import { SleepTimersService } from '../../sleep-timers/sleep-timers.service';
import type { MacModule, ModuleContext } from '../types/mac-module';
import { SLEEP_QUERY_LIMIT } from './constants/sleep-limits';
import { SLEEP_CHANGES } from './constants/sleep-guard-changes';
import { SLEEP_SETTINGS } from './constants/sleep-settings';
import { sleepDockMenu } from './helpers/sleep-dock-menu';
import { sleepStatus } from './helpers/sleep-status';
import { sessionCardLive, sessionPlan } from '../helpers/session-card';
import { sessionEndClock } from '../../mac-sessions/helpers/format-clock';
import { buildHistoryPage, sleepHistoryLive } from './pages/history-page';
import { buildSleepSettingsPage } from './pages/settings-page';
import { buildSleepTrackingPage } from './pages/tracking-page';
import { buildTimerPage } from './pages/timer-page';

/**
 * Модуль «Sleeper»: окрема сесія, як Awake. Рахує і присипляє Mac сама Mac-аппка,
 * вона ж закриває сесію Awake при старті таймера (і навпаки). Агент пише історію і шле сповіщення.
 */
@Injectable()
export class SleepMacModule implements MacModule, OnModuleInit, OnModuleDestroy {
  readonly id = 'sleep';
  readonly title = 'Sleeper';
  readonly icon = { symbol: 'moon.zzz.fill', tone: 'indigo' } as const;
  readonly permissions: MacModule['permissions'] = [];
  readonly settings = SLEEP_SETTINGS;
  readonly guardChanges = Object.values(SLEEP_CHANGES);

  readonly notifications = SLEEP_NOTIFICATIONS;
  private _stale?: Subscription;

  /** Історія таймерів — джерело `sleep.history`: вузол сторінки просить її сам, у стейті її немає. */
  readonly data: ModuleDataSource[] = [{ name: SLEEP_DATA.history, scope: 'all', build: () => ({ items: sleepHistoryLive(this._recent()) }) }];

  constructor(
    private readonly _timers: SleepTimersService,
    private readonly _moduleRef: ModuleRef,
    private readonly _events: ModuleEventsService,
  ) {}

  /** Новий чи закритий таймер: джерело змінилось. */
  onModuleInit() {
    this._stale = this._timers.changed$.subscribe(() => this._events.publish(DataStaleEvent.type, new DataStaleEvent(sleepDataSource(SLEEP_DATA.history))));
  }

  onModuleDestroy() {
    this._stale?.unsubscribe();
  }

  /** `sleep.session`: таймер веде сервер (через реєстр), інакше стара аппка — з стану Mac. */
  getSession(ctx: ModuleContext) {
    const server = this._moduleRef.get(ModulesService, { strict: false }).serverSession(this.id);
    if (server !== undefined) return server && serverSessionState(server, 'sleepAt');
    return ctx.mac?.sleepAt ? appSessionState(ctx.mac.sleepStartedAt ?? ctx.mac.sleepAt, ctx.mac.sleepAt, 'sleepAt') : null;
  }

  status(ctx: ModuleContext) {
    return sleepStatus(ctx.mac);
  }

  pages(ctx: ModuleContext): UiPage[] {
    return [buildTimerPage(ctx), buildSleepSettingsPage(ctx), buildSleepTrackingPage(ctx, () => this._recent()), buildHistoryPage()];
  }

  private _recent() {
    return this._timers.findMany({ pagination: { limit: SLEEP_QUERY_LIMIT } });
  }

  /** Картка таймера: яку показати і що запустить «Старт» (`sleep.view.card` / `.plan`). */
  view(ctx: ModuleContext): Record<string, unknown> {
    const plan = sessionPlan(ctx, () => ctx.sessionSetting<number>('minutes') * 60);
    return {
      ...sessionCardLive(ctx.mac !== null, ctx.session() !== null || Boolean(ctx.mac?.sleepAt), plan, null, sessionEndClock(ctx.session(), new Date())),
    };
  }

  dockMenu(ctx: ModuleContext): UiNode[] {
    return sleepDockMenu(ctx);
  }
}
