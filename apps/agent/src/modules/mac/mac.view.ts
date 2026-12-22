import { Injectable } from '@nestjs/common';
import type { SettingValue } from '@macontrol/contracts';
import { UiModuleView } from '../declarations';
import type { ModuleContext, ModulePagesContext } from '../types/module-manifest';
import { MAC_NOTIFICATIONS } from './constants/mac-notifications';
import { isMetricKey, MAC_SETTINGS } from './constants/mac-settings';
import { macLive } from './helpers/mac-live';
import { macStatus } from './helpers/mac-status';
import { MacNotifications, MacPermissions, MacSettings, MacStatus, MacUiModule } from './mac.decorators';
import { buildMacLayout } from './pages';

/**
 * Системний модуль «Стан Mac»: стежить за живленням, зарядом, температурою і попереджає про них.
 * Awake не володіє станом, лише читає його (ctx.mac) для своєї сесії.
 */
// TODO(cleanup): settings, permissions, notifications and status sit on the view, the module has no service of its own.
@MacUiModule({ title: 'Стан Mac', icon: { symbol: 'waveform.path.ecg', tone: 'green' }, stateKey: 'mac' })
@MacPermissions(['thermalRead'])
@MacSettings(MAC_SETTINGS)
@MacNotifications(MAC_NOTIFICATIONS)
@Injectable()
export class MacView extends UiModuleView {
  @MacStatus()
  status(ctx: ModuleContext) {
    return macStatus(ctx.mac);
  }

  override layout(ctx: ModulePagesContext) {
    return buildMacLayout(ctx);
  }

  override view(ctx: ModuleContext): Record<string, unknown> {
    return macLive(ctx.mac);
  }

  override onSettingChanged(key: string, value: SettingValue, ctx: ModuleContext) {
    // Заміри пише сервер; Mac-аппці ці налаштування ні до чого.
    if (isMetricKey(key)) return;
    ctx.sendToMac({ action: 'setting', key: `system.${key}`, value: value ?? undefined }, 'web');
  }
}
