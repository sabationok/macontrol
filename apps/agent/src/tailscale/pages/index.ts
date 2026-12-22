import type { UiPage } from '@macontrol/contracts';
import type { ModulePagesContext } from '../../modules/types/module-manifest';
import { buildTailscalePage } from './tailscale-page';

export function buildTailscaleLayout(ctx: ModulePagesContext): UiPage[] {
  return [buildTailscalePage(ctx.settingNode('enabled'))];
}
