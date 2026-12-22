import { TAILSCALE_NOTIFICATIONS } from './constants/tailscale-notifications';
import type { TailscaleState } from '@macontrol/contracts';
import { Injectable } from '@nestjs/common';
import { TAILSCALE_LABEL } from '../connections';
import { isRemoteAllowed } from '../modules/bot/constants/remote-access';
import type { ModuleManifest, ModuleContext, StatusFields } from '../modules/types/module-manifest';
import { TAILSCALE_MODULE, TAILSCALE_SETTINGS } from './constants/tailscale-settings';
import { tailscaleView } from './pages/tailscale-page';
import { TailscaleService } from './services/tailscale';
import { buildTailscaleLayout } from './pages';

/** Tailscale у MaControl: своя вкладка з перемикачем модуля і станом tailnet; вибір шляху — на Огляді Агента. */
@Injectable()
export class TailscaleMacModule implements ModuleManifest {
  readonly id = TAILSCALE_MODULE;
  readonly title = TAILSCALE_LABEL;
  readonly icon = { symbol: 'point.3.connected.trianglepath.dotted', tone: 'accent' } as const;
  readonly permissions: ModuleManifest['permissions'] = [];
  readonly settings = TAILSCALE_SETTINGS;

  readonly notifications = TAILSCALE_NOTIFICATIONS;

  readonly proxies: ModuleManifest['proxies'] = [{
    protocol: 'http',
    provider: 'tailscale',
    via: 'web',
    title: this.title,
    icon: this.icon,
    status: () => {
      const state = this._tailscale.state;
      if (!state.installed) return { online: false, hint: 'Tailscale не встановлено' };
      if (!state.running) return { online: false, hint: state.error ?? 'Mac не в tailnet' };
      return { online: state.serving, hint: state.serving && state.url ? state.url : 'serve вимкнено' };
    },
  }];

  constructor(private readonly _tailscale: TailscaleService) {}

  readonly layout = buildTailscaleLayout;

  live(): TailscaleState['live'] {
    const { installed, running, serving } = this._tailscale.state;
    return { installed, running, serving };
  }

  /** `tailscale.view.*`: стан модуля з налаштування і serve, рядок tailnet і адреса. */
  view(ctx: ModuleContext): Record<string, unknown> {
    const enabled = ctx.setting<boolean>('enabled');
    return tailscaleView(this._tailscale.state, enabled, enabled && isRemoteAllowed(ctx, 'tailscale'));
  }

  status(): StatusFields | null {
    const { installed, running, serving, dnsName } = this._tailscale.state;
    return installed ? { running, serving, host: serving ? dnsName : null } : null;
  }
}
