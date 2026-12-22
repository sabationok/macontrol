import type { ProximityState } from '@macontrol/contracts';
import { Injectable } from '@nestjs/common';
import type { SettingDefinition } from '@macontrol/contracts';
import type { ModuleManifest, ModuleDictionaries, ModuleContext, StatusFields } from '../modules/types/module-manifest';
import { NO_DEVICE_OPTION, PROXIMITY_DEVICE_DICT, PROXIMITY_MODULE, buildProximitySettings } from './constants/proximity-settings';
import { proximityView } from './helpers/proximity-view';
import { ProximityService } from './services/proximity';
import { buildProximityLayout } from './pages';

/** Модуль «Поруч»: блокує екран, коли вибраний iPhone чи Apple Watch відходить від Mac. Сканує Bluetooth воркер на запит сервера. */
@Injectable()
export class ProximityMacModule implements ModuleManifest {
  readonly id = PROXIMITY_MODULE;
  readonly title = 'Поруч';
  readonly icon = { symbol: 'iphone.radiowaves.left.and.right', tone: 'indigo' } as const;
  readonly permissions: ModuleManifest['permissions'] = [];

  constructor(private readonly _proximity: ProximityService) {}

  /** Варіанти «Пристрій» — з поточного звіту воркера, тому опис будується щоразу. */
  get settings(): SettingDefinition[] {
    return buildProximitySettings(this._proximity.deviceOptions());
  }

  readonly layout = buildProximityLayout;

  live(): ProximityState['live'] {
    const { bluetooth, target, watching, lastLockAt } = this._proximity.state;
    return { bluetooth, rssi: target?.rssi ?? null, watching, lastLockAt };
  }

  view(ctx: ModuleContext): Record<string, unknown> {
    return proximityView(this._proximity.state, ctx.settingDefinition('enabled').hint, Date.now());
  }

  /** Варіанти «Пристрою»: що видно зараз і вибраний, навіть якщо його не видно. */
  dicts(): ModuleDictionaries {
    return { options: { [PROXIMITY_DEVICE_DICT]: [NO_DEVICE_OPTION, ...this._proximity.deviceOptions()] } };
  }

  status(): StatusFields | null {
    const { config, lastLockAt } = this._proximity.state;
    return config.enabled ? { lastLockAt } : null;
  }
}
