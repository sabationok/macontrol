import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { SleepTimerEvent } from '@macontrol/contracts';
import { filter, type Subscription } from 'rxjs';
import { formatHhmm } from '../../../common/format-hhmm';
import { MacBridgeService } from '../../../mac-bridge/services/mac-bridge.service';
import { ModuleEventsService } from '../../../common/events/module-events.service';
import { ModuleNotifyEvent } from '../../../common/events/module-notify.event';

/** Події таймера сну → сповіщення Telegram. Перемикачі `events.sleep.*` — Telegram → Сповіщення. */
@Injectable()
export class SleepTimerEventsListener implements OnModuleInit, OnModuleDestroy {
  private _subscription: Subscription | null = null;

  constructor(
    private readonly _bridge: MacBridgeService,
    private readonly _events: ModuleEventsService,
  ) {}

  onModuleInit() {
    this._subscription = this._bridge.sleepTimers$
      .pipe(filter((event) => !event.silent))
      .subscribe((event) => this._notify(event));
  }

  onModuleDestroy() {
    this._subscription?.unsubscribe();
  }

  private _notify(event: SleepTimerEvent) {
    const fields = { minutes: event.minutes, until: formatHhmm(event.sleepAt) ?? '—' };
    if (event.event === 'start') {
      this._events.notify(new ModuleNotifyEvent({ source: 'sleep', type: 'start', title: `🌙 Sleeper: засне о ${fields.until}`, fields }));
      return;
    }
    const title = event.reason === 'Mac заснув' ? '💤 Sleeper: засинаю' : '🌙 Sleeper завершено';
    this._events.notify(new ModuleNotifyEvent({ source: 'sleep', type: 'stop', title, fields: { ...fields, reason: event.reason ?? '—' } }));
  }
}
