import { SESSION_ENDING_NOTIFICATIONS } from '../../session-ending/constants/session-ending-notifications';
import { map, merge } from 'rxjs';
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { ModulesService } from '../modules.service';
import { appSessionState, serverSessionState } from '../helpers/state-tree';
import type { SettingValue, UiNode, UiPage } from '@macontrol/contracts';
import { LogsService } from '../../logs/logs.service';
import { DataStaleEvent } from '../../common/events/data-stale.event';
import { ModuleEventsService } from '../../common/events/module-events.service';
import type { Subscription } from 'rxjs';
import type { ModuleDataSource } from '../types/module-data';
import { AWAKE_DATA, awakeDataSource } from './constants/awake-data';
import { SessionsService } from '../../sessions/sessions.service';
import { AWAKE_MESSAGING } from './constants/awake-messaging';
import type { MacModule, ModuleContext } from '../types/mac-module';
import { awakeDockMenu } from './helpers/awake-dock-menu';
import { awakeStatus } from './helpers/awake-status';
import { PowerSwitchTracker, powerNowLive } from './helpers/power-now';
import { sessionCardLive, sessionPlan } from '../helpers/session-card';
import { sessionEndClock } from '../../mac-sessions/helpers/format-clock';
import { AWAKE_CHANGES } from './constants/awake-guard-changes';
import { AWAKE_SETTINGS } from './constants/awake-settings';
import { LOG_QUERY_LIMIT, TRACKING_HISTORY_LIMIT } from './constants/session-limits';
import { awakeLogLive, buildLogPage } from './pages/log-page';
import { buildSessionPage } from './pages/session-page';
import { buildSessionSettingsPage } from './pages/session-settings-page';
import { awakeHistoryLive, buildAwakeHistoryPage } from './pages/history-page';
import { buildTrackingPage } from './pages/tracking-page';

/** Модуль Awake: сесія (Mac не спить), її налаштування, історія сесій і журнал. */
@Injectable()
export class AwakeMacModule implements MacModule, OnModuleInit, OnModuleDestroy {
  readonly id = 'awake';
  readonly title = 'Awake';
  readonly icon = { symbol: 'cup.and.saucer.fill', tone: 'orange' } as const;
  readonly permissions: MacModule['permissions'] = ['sleepControl', 'thermalRead'];
  readonly settings = AWAKE_SETTINGS;
  readonly messaging = AWAKE_MESSAGING;
  /** Спільне джерело попереджень Awake і Sleeper зі збереженими ключами `events.ending.*`. */
  readonly notifications = SESSION_ENDING_NOTIFICATIONS;
  readonly guardChanges = Object.values(AWAKE_CHANGES);
  private readonly _powerSwitch = new PowerSwitchTracker();
  private _stale?: Subscription;

  /** Історія сесій і журнал — джерела: вузол сторінки просить їх сам (`awake.history`, `awake.log`), у стейті їх немає. */
  readonly data: ModuleDataSource[] = [
    {
      name: AWAKE_DATA.history,
      scope: 'all',
      build: () => ({ items: awakeHistoryLive(this._sessions.findMany({ pagination: { limit: TRACKING_HISTORY_LIMIT } }), new Date()) }),
    },
    {
      name: AWAKE_DATA.log,
      scope: 'all',
      build: () => ({ items: awakeLogLive(this._logs.findMany({ pagination: { limit: LOG_QUERY_LIMIT } }), new Date()) }),
    },
  ];

  status(ctx: ModuleContext) {
    return awakeStatus(ctx.mac);
  }

  constructor(
    private readonly _sessions: SessionsService,
    private readonly _logs: LogsService,
    private readonly _moduleRef: ModuleRef,
    private readonly _events: ModuleEventsService,
  ) {}

  /** Нова сесія чи запис журналу: джерело змінилось, клієнти, що його дивляться, перезапитають. */
  onModuleInit() {
    this._stale = merge(
      this._sessions.changed$.pipe(map(() => AWAKE_DATA.history)),
      this._logs.changed$.pipe(map(() => AWAKE_DATA.log)),
    ).subscribe((name) => this._events.publish(DataStaleEvent.type, new DataStaleEvent(awakeDataSource(name))));
  }

  onModuleDestroy() {
    this._stale?.unsubscribe();
  }

  /**
   * `awake.session`: сесію веде сервер (MacSessionsService через реєстр; ModulesService беремо при потребі, він сам
   * отримує цей модуль у списку), інакше стара аппка — з стану Mac.
   */
  getSession(ctx: ModuleContext) {
    const server = this._moduleRef.get(ModulesService, { strict: false }).serverSession(this.id);
    if (server !== undefined) return server && serverSessionState(server, 'until');
    return ctx.mac?.active ? appSessionState(ctx.mac.startedAt ?? '', ctx.mac.until, 'until') : null;
  }

  pages(ctx: ModuleContext): UiPage[] {
    return [
      buildSessionPage(ctx),
      buildSessionSettingsPage(ctx),
      buildTrackingPage(ctx, (kind, window) => this._sessions.chartPoints(kind, window)),
      buildAwakeHistoryPage(),
      buildLogPage(),
    ];
  }

  /** Картка сесії (`awake.view.card` / `.plan`) і рядок «Зараз: від мережі · 84%» (`awake.view.powerNow`). */
  view(ctx: ModuleContext): Record<string, unknown> {
    const plan = sessionPlan(ctx, () => ctx.sessionSetting<number>('duration') * 60);
    const since = ctx.mac ? this._powerSwitch.observe(ctx.mac.power, new Date()) : null;
    return {
      ...sessionCardLive(ctx.mac !== null, ctx.session() !== null || Boolean(ctx.mac?.active), plan, ctx.missingPermission('sleepControl'), sessionEndClock(ctx.session(), new Date())),
      ...powerNowLive(ctx.mac, since),
    };
  }

  dockMenu(ctx: ModuleContext): UiNode[] {
    return awakeDockMenu(ctx);
  }

  onSettingChanged(key: string, value: SettingValue, ctx: ModuleContext) {
    ctx.sendToMac({ action: 'setting', key: `awake.${key}`, value: value ?? undefined }, 'web');
  }
}
