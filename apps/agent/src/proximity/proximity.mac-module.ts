import { Injectable } from '@nestjs/common';
import type { AppDicts, LiveValue, SettingDefinition, UiPage } from '@macontrol/contracts';
import type { MacModule, ModuleContext, StatusFields } from '../modules/types/mac-module';
import { NO_DEVICE_OPTION, PROXIMITY_DEVICE_DICT, PROXIMITY_MODULE, buildProximitySettings } from './constants/proximity-settings';
import { proximityLive } from './helpers/proximity-live';
import { buildProximityPage } from './pages/proximity-page';
import { ProximityService } from './services/proximity';

/** Модуль «Поруч»: блокує екран, коли вибраний iPhone чи Apple Watch відходить від Mac. Сканує Bluetooth воркер на запит сервера. */
@Injectable()
export class ProximityMacModule implements MacModule {
  readonly id = PROXIMITY_MODULE;
  readonly title = 'Поруч';
  readonly icon = { symbol: 'iphone.radiowaves.left.and.right', tone: 'indigo' } as const;
  readonly permissions: MacModule['permissions'] = [];

  constructor(private readonly _proximity: ProximityService) {}

  /** Варіанти «Пристрій» — з поточного звіту воркера, тому опис будується щоразу. */
  get settings(): SettingDefinition[] {
    return buildProximitySettings(this._proximity.deviceOptions());
  }

  pages(ctx: ModuleContext): UiPage[] {
    return [buildProximityPage(ctx)];
  }

  live(ctx: ModuleContext): Record<string, LiveValue> {
    return proximityLive(this._proximity.state, ctx.settingDefinition('enabled').hint, Date.now());
  }

  /** Варіанти «Пристрою»: що видно зараз і вибраний, навіть якщо його не видно. */
  dicts(): Partial<AppDicts> {
    return { options: { [PROXIMITY_DEVICE_DICT]: [NO_DEVICE_OPTION, ...this._proximity.deviceOptions()] } };
  }

  status(): StatusFields | null {
    const { config, lastLockAt } = this._proximity.state;
    return config.enabled ? { lastLockAt } : null;
  }
}
