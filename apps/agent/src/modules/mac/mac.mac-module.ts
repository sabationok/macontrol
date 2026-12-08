import { Injectable } from '@nestjs/common';
import { merge } from 'rxjs';
import type { LiveValue, SettingValue, UiPage } from '@macontrol/contracts';
import { TelegramNotificationsService } from '../../telegram/notifications';
import { NetworksService } from '../../networks';
import type { MacModule, ModuleContext } from '../types/mac-module';
import { MAC_NOTIFICATIONS } from './constants/mac-notifications';
import { macLive } from './helpers/mac-live';
import { macStatus } from './helpers/mac-status';
import { isMetricKey, MAC_SETTINGS } from './constants/mac-settings';
import { buildStatusPage } from './pages/status-page';

/**
 * Системний модуль «Стан Mac»: стежить за живленням, зарядом, температурою і попереджає про них.
 * Його сторінка в системній групі меню. Awake не володіє станом, лише читає його (ctx.mac) для своєї сесії.
 */
@Injectable()
export class MacStateMacModule implements MacModule {
  readonly id = 'system';
  readonly title = 'Стан Mac';
  readonly icon = { symbol: 'waveform.path.ecg', tone: 'green' } as const;
  readonly permissions: MacModule['permissions'] = ['thermalRead'];
  readonly settings = MAC_SETTINGS;

  constructor(
    notifications: TelegramNotificationsService,
    private readonly _networks: NetworksService,
  ) {
    notifications.register(MAC_NOTIFICATIONS);
  }

  /** Довіру змінили або Mac перейшов в іншу мережу: «· довірена» в рядку мережі. */
  get liveChanged$() {
    return merge(this._networks.changed$, this._networks.currentChanged$);
  }

  status(ctx: ModuleContext) {
    return macStatus(ctx.mac);
  }

  pages(ctx: ModuleContext): UiPage[] {
    return [buildStatusPage(ctx)];
  }

  live(ctx: ModuleContext): Record<string, LiveValue> {
    return macLive(ctx.mac, this._networks.isCurrentTrusted);
  }

  onSettingChanged(key: string, value: SettingValue, ctx: ModuleContext) {
    // Заміри пише сервер; Mac-аппці ці налаштування ні до чого.
    if (isMetricKey(key)) return;
    ctx.sendToMac({ action: 'setting', key: `system.${key}`, value }, 'web');
  }
}
