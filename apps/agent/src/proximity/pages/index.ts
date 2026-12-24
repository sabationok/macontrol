import type { UiPage } from '@macontrol/contracts';
import type { ModulePagesContext } from '../../modules/types/module-manifest';
import { buildProximityPage } from './proximity-page';

export function buildProximityLayout(ctx: ModulePagesContext): UiPage[] {
  return [buildProximityPage(ctx)];
}
