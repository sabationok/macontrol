import type { UiPage } from '@macontrol/contracts';
import type { ModulePagesContext } from '../../types/module-manifest';
import { buildStatusPage } from './status-page';

export function buildMacLayout(ctx: ModulePagesContext): UiPage[] {
  return [buildStatusPage(ctx)];
}
