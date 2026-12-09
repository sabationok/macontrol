import { merge, type Observable } from 'rxjs';
import { Injectable } from '@nestjs/common';
import type { LiveValue, SettingValue, UiNode, UiPage } from '@macontrol/contracts';
import { LogsService } from '../../logs/logs.service';
import { SessionsService } from '../../sessions/sessions.service';
import { TelegramNotificationsService } from '../../telegram/notifications';
import { AWAKE_NOTIFICATIONS } from './constants/awake-notifications';
import type { MacModule, ModuleContext } from '../types/mac-module';
import { awakeDockMenu } from './helpers/awake-dock-menu';
import { awakeStatus } from './helpers/awake-status';
import { PowerSwitchTracker, powerNowLive } from './helpers/power-now';
import { durationSeconds } from './helpers/session-plan';
import { sessionCardLive, sessionPlan } from '../helpers/session-card';
import { AWAKE_SETTINGS } from './constants/awake-settings';
import { LOG_QUERY_LIMIT, TRACKING_HISTORY_LIMIT } from './constants/session-limits';
import { STATS_PERIOD_KEY } from '../../stats';
import { awakeLogLive, buildLogPage } from './pages/log-page';
import { buildSessionPage } from './pages/session-page';
import { buildSessionSettingsPage } from './pages/session-settings-page';
import { awakeHistoryLive, buildAwakeHistoryPage } from './pages/history-page';
import { buildTrackingPage } from './pages/tracking-page';

/** Модуль Awake: сесія (Mac не спить), її налаштування, історія сесій і журнал. */
@Injectable()
export class AwakeMacModule implements MacModule {
  readonly id = 'awake';
  readonly title = 'Awake';
  readonly icon = { symbol: 'cup.and.saucer.fill', tone: 'orange' } as const;
  readonly permissions: MacModule['permissions'] = ['sleepControl', 'thermalRead'];
  readonly settings = AWAKE_SETTINGS;
  private readonly _powerSwitch = new PowerSwitchTracker();

  status(ctx: ModuleContext) {
    return awakeStatus(ctx.mac);
  }

  constructor(
    private readonly _sessions: SessionsService,
    private readonly _logs: LogsService,
    notifications: TelegramNotificationsService,
  ) {
    notifications.register(AWAKE_NOTIFICATIONS);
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

  /** Картка сесії (`live.awake.card` / `.plan`) і рядок «Зараз: від мережі · 84%» (`live.awake.powerNow*`). */
  live(ctx: ModuleContext): Record<string, LiveValue> {
    const plan = sessionPlan(ctx, () => durationSeconds(ctx.sessionSetting<string>('duration')));
    const since = ctx.mac ? this._powerSwitch.observe(ctx.mac.power, new Date()) : null;
    return {
      ...sessionCardLive(ctx.mac !== null, ctx.session() !== null || Boolean(ctx.mac?.active), plan, ctx.missingPermission('sleepControl')),
      ...powerNowLive(ctx.mac, since),
      history: awakeHistoryLive(this._sessions.findMany({ pagination: { limit: TRACKING_HISTORY_LIMIT } }), new Date()),
      log: awakeLogLive(this._logs.findMany({ pagination: { limit: LOG_QUERY_LIMIT } }), new Date()),
    };
  }

  /** Нова сесія в історії чи новий запис журналу перезбирають `live.awake`. */
  get liveChanged$(): Observable<void> {
    return merge(this._sessions.changed$, this._logs.changed$);
  }

  dockMenu(ctx: ModuleContext): UiNode[] {
    return awakeDockMenu(ctx);
  }

  onSettingChanged(key: string, value: SettingValue, ctx: ModuleContext) {
    // Вкладка періоду трекінгу — налаштування сторінки, Mac-аппці воно ні до чого.
    if (key === STATS_PERIOD_KEY) return;
    ctx.sendToMac({ action: 'setting', key: `awake.${key}`, value }, 'web');
  }
}
