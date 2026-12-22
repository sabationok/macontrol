import { Injectable } from '@nestjs/common';
import type { SettingValue } from '@macontrol/contracts';
import type { ModuleManifest, ModuleContext } from '../types/module-manifest';
import { MAC_NOTIFICATIONS } from './constants/mac-notifications';
import { macLive } from './helpers/mac-live';
import { macStatus } from './helpers/mac-status';
import { isMetricKey, MAC_SETTINGS } from './constants/mac-settings';
import { buildMacLayout } from './pages';

/**
 * Системний модуль «Стан Mac»: стежить за живленням, зарядом, температурою і попереджає про них.
 * Його сторінка в системній групі меню. Awake не володіє станом, лише читає його (ctx.mac) для своєї сесії.
 */
@Injectable()
export class MacStateMacModule implements ModuleManifest {
  readonly id = 'system';
  /** Гілка стейту — `mac` (спільний предмет); БД і дії лишаються за `system`. */
  readonly stateKey = 'mac';
  readonly title = 'Стан Mac';
  readonly icon = { symbol: 'waveform.path.ecg', tone: 'green' } as const;
  readonly permissions: ModuleManifest['permissions'] = ['thermalRead'];
  readonly settings = MAC_SETTINGS;

  readonly notifications = MAC_NOTIFICATIONS;

  status(ctx: ModuleContext) {
    return macStatus(ctx.mac);
  }

  readonly layout = buildMacLayout;

  view(ctx: ModuleContext): Record<string, unknown> {
    return macLive(ctx.mac);
  }

  onSettingChanged(key: string, value: SettingValue, ctx: ModuleContext) {
    // Заміри пише сервер; Mac-аппці ці налаштування ні до чого.
    if (isMetricKey(key)) return;
    ctx.sendToMac({ action: 'setting', key: `system.${key}`, value: value ?? undefined }, 'web');
  }
}
