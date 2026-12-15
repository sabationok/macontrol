import type { UiPage } from '@macontrol/contracts';
import type { ModulePagesContext } from '../../types/mac-module';
import { buildKeepersPage } from './keepers-page';
import { buildKeepersAppsPage } from './keepers-apps-page';
import { buildKeepersRulesPage } from './keepers-rules-page';

export function buildKeepersLayout(ctx: ModulePagesContext): UiPage[] {
  return [buildKeepersPage(), buildKeepersAppsPage(), buildKeepersRulesPage(ctx)];
}
