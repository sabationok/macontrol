import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Subscription } from 'rxjs';
import { describeUserAgent } from '../../devices/helpers/describe-user-agent';
import { PairingService } from '../../devices/services/pairing.service';
import { ModuleEventsService } from '../../common/events/module-events.service';
import { ModuleNotifyEvent } from '../../common/events/module-notify.event';
import { DashboardPasswordService } from '../../web-auth';
import type { PasswordEvent } from '../../web-auth';

/** Пароль Web UI в Telegram: змінено на Mac, пристрій вичерпав ліміт спроб. Тут, бо devices уже імпортує web-auth. */
@Injectable()
export class WebAuthEventsListener implements OnModuleInit, OnModuleDestroy {
  private readonly _subscription = new Subscription();

  constructor(
    private readonly _password: DashboardPasswordService,
    private readonly _pairing: PairingService,
    private readonly _events: ModuleEventsService,
  ) {}

  onModuleInit() {
    this._subscription.add(this._password.events$.subscribe((event) => this._notify(event)));
  }

  onModuleDestroy() {
    this._subscription.unsubscribe();
  }

  private _notify(event: PasswordEvent) {
    if (event.type === 'changed') {
      this._events.notify(new ModuleNotifyEvent({ source: 'web-auth', type: 'password-changed', title: '🔑 Пароль Web UI змінено на Mac', fields: {} }));
      return;
    }
    const device = this._pairing.devices().find((row) => row.id === event.deviceId);
    this._events.notify(new ModuleNotifyEvent({
      source: 'web-auth',
      type: 'password-locked',
      title: '⛔️ Забагато хибних спроб пароля Web UI',
      fields: { device: describeUserAgent(device?.userAgent ?? null), attempts: String(event.failures), pause: '15 хв' },
    }));
  }
}
