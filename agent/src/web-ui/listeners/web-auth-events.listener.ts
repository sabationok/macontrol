import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Subscription } from 'rxjs';
import { describeUserAgent } from '../../devices/helpers/describe-user-agent';
import { PairingService } from '../../devices/services/pairing.service';
import { TelegramNotificationsService } from '../../telegram/notifications';
import { DashboardPasswordService } from '../../web-auth/services/dashboard-password.service';
import type { PasswordEvent } from '../../web-auth/types/password-event.types';
import { WEB_AUTH_NOTIFICATIONS } from '../constants/web-auth-notifications';

/** Пароль Web UI в Telegram: змінено на Mac, пристрій вичерпав ліміт спроб. Тут, бо devices уже імпортує web-auth. */
@Injectable()
export class WebAuthEventsListener implements OnModuleInit, OnModuleDestroy {
  private readonly _subscription = new Subscription();

  constructor(
    private readonly _password: DashboardPasswordService,
    private readonly _pairing: PairingService,
    private readonly _notifications: TelegramNotificationsService,
  ) {
    _notifications.register(WEB_AUTH_NOTIFICATIONS);
  }

  onModuleInit() {
    this._subscription.add(this._password.events$.subscribe((event) => this._notify(event)));
  }

  onModuleDestroy() {
    this._subscription.unsubscribe();
  }

  private _notify(event: PasswordEvent) {
    if (event.type === 'changed') {
      this._notifications.notify({ source: 'web-auth', type: 'password-changed', title: '🔑 Пароль Web UI змінено на Mac', fields: {} });
      return;
    }
    const device = this._pairing.devices().find((row) => row.id === event.deviceId);
    this._notifications.notify({
      source: 'web-auth',
      type: 'password-locked',
      title: '⛔️ Забагато хибних спроб пароля Web UI',
      fields: { device: describeUserAgent(device?.userAgent ?? null), attempts: String(event.failures), pause: '15 хв' },
    });
  }
}
