import { Injectable } from '@nestjs/common';
import type { TailscaleState } from '@macontrol/contracts';
import { TAILSCALE_LABEL } from '../connections';
import { UiModuleView } from '../modules/declarations';
import { isRemoteAllowed } from '../modules/bot/constants/remote-access';
import type { ModuleContext, ModulePagesContext } from '../modules/types/module-manifest';
import { TAILSCALE_ICON } from './constants/tailscale-icon';
import { tailscaleView } from './pages/tailscale-page';
import { buildTailscaleLayout } from './pages';
import { TailscaleService } from './services/tailscale';
import { TailscaleUiModule } from './tailscale.decorators';

/** Tailscale у MaControl: своя вкладка з перемикачем модуля і станом tailnet; вибір шляху — на Огляді Агента. */
// The title comes from `TAILSCALE_LABEL` of the connections module, which may import this one back: read it when the class is decorated, not before.
@TailscaleUiModule({ title: TAILSCALE_LABEL, icon: TAILSCALE_ICON })
@Injectable()
export class TailscaleView extends UiModuleView {
  constructor(private readonly _tailscale: TailscaleService) {
    super();
  }

  override layout(ctx: ModulePagesContext) {
    return buildTailscaleLayout(ctx);
  }

  override live(): TailscaleState['live'] {
    const { installed, running, serving } = this._tailscale.state;
    return { installed, running, serving };
  }

  /** `tailscale.view.*`: стан модуля з налаштування і serve, рядок tailnet і адреса. */
  override view(ctx: ModuleContext): Record<string, unknown> {
    const enabled = ctx.setting<boolean>('enabled');
    return tailscaleView(this._tailscale.state, enabled, enabled && isRemoteAllowed(ctx, 'tailscale'));
  }
}
