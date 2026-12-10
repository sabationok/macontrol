import type { Observable } from 'rxjs';
import { Injectable } from '@nestjs/common';
import type { LiveValue, UiNode, UiPage } from '@macontrol/contracts';
import { SleepTimersService } from '../../sleep-timers/sleep-timers.service';
import type { MacModule, ModuleContext } from '../types/mac-module';
import { SLEEP_QUERY_LIMIT } from './constants/sleep-limits';
import { SLEEP_SETTINGS } from './constants/sleep-settings';
import { sleepDockMenu } from './helpers/sleep-dock-menu';
import { sleepStatus } from './helpers/sleep-status';
import { sessionCardLive, sessionPlan } from '../helpers/session-card';
import { buildHistoryPage, sleepHistoryLive } from './pages/history-page';
import { buildSleepSettingsPage } from './pages/settings-page';
import { buildSleepTrackingPage } from './pages/tracking-page';
import { buildTimerPage } from './pages/timer-page';

/**
 * Модуль «Sleeper»: окрема сесія, як Awake. Рахує і присипляє Mac сама Mac-аппка,
 * вона ж закриває сесію Awake при старті таймера (і навпаки). Агент пише історію і шле сповіщення.
 */
@Injectable()
export class SleepMacModule implements MacModule {
  readonly id = 'sleep';
  readonly title = 'Sleeper';
  readonly icon = { symbol: 'moon.zzz.fill', tone: 'indigo' } as const;
  readonly permissions: MacModule['permissions'] = [];
  readonly settings = SLEEP_SETTINGS;

  constructor(private readonly _timers: SleepTimersService) {}

  status(ctx: ModuleContext) {
    return sleepStatus(ctx.mac);
  }

  pages(ctx: ModuleContext): UiPage[] {
    return [buildTimerPage(ctx), buildSleepSettingsPage(ctx), buildSleepTrackingPage(ctx, () => this._recent()), buildHistoryPage()];
  }

  /** Новий чи закритий таймер перезбирає `live.sleep` (історію). */
  get liveChanged$(): Observable<void> {
    return this._timers.changed$;
  }

  private _recent() {
    return this._timers.findMany({ pagination: { limit: SLEEP_QUERY_LIMIT } });
  }

  /** Картка таймера: яку показати і що запустить «Старт» (`live.sleep.card` / `.plan`), історія таймерів. */
  live(ctx: ModuleContext): Record<string, LiveValue> {
    const plan = sessionPlan(ctx, () => Number(ctx.sessionSetting<string>('minutes')) * 60);
    return {
      ...sessionCardLive(ctx.mac !== null, ctx.session() !== null || Boolean(ctx.mac?.sleepAt), plan),
      history: sleepHistoryLive(this._recent()),
    };
  }

  dockMenu(ctx: ModuleContext): UiNode[] {
    return sleepDockMenu(ctx);
  }
}
