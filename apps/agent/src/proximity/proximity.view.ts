import { Injectable } from '@nestjs/common';
import type { ProximityState } from '@macontrol/contracts';
import { UiModuleView } from '../modules/declarations';
import type { ModuleContext, ModuleDictionaries } from '../modules/types/module-manifest';
import { NO_DEVICE_OPTION, PROXIMITY_DEVICE_DICT } from './constants/proximity-settings';
import { proximityView } from './helpers/proximity-view';
import { buildProximityLayout } from './pages';
import { ProximityUiModule } from './proximity.decorators';
import { ProximityService } from './services/proximity';

/** Модуль «Поруч»: блокує екран, коли вибраний iPhone чи Apple Watch відходить від Mac. Сканує Bluetooth воркер на запит сервера. */
@ProximityUiModule({ title: 'Поруч', icon: { symbol: 'iphone.radiowaves.left.and.right', tone: 'indigo' } })
@Injectable()
export class ProximityView extends UiModuleView {
  constructor(private readonly _proximity: ProximityService) {
    super();
  }

  override layout(ctx: Parameters<typeof buildProximityLayout>[0]) {
    return buildProximityLayout(ctx);
  }

  override live(): ProximityState['live'] {
    const { bluetooth, target, watching, lastLockAt } = this._proximity.state;
    return { bluetooth, rssi: target?.rssi ?? null, watching, lastLockAt };
  }

  override view(ctx: ModuleContext): Record<string, unknown> {
    return proximityView(this._proximity.state, ctx.settingDefinition('enabled').hint, Date.now());
  }

  /** Варіанти «Пристрою»: що видно зараз і вибраний, навіть якщо його не видно. */
  override dicts(): ModuleDictionaries {
    return { options: { [PROXIMITY_DEVICE_DICT]: [NO_DEVICE_OPTION, ...this._proximity.deviceOptions()] } };
  }
}
