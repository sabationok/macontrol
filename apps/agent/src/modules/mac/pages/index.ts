import type { UiPage } from '@macontrol/contracts';
import type { ModulePagesContext } from '../../types/mac-module';
import { buildStatusPage } from './status-page';

export function buildMacLayout(ctx: ModulePagesContext): UiPage[] {
  return [buildStatusPage(ctx)];
}
