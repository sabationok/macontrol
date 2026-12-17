import type { UiPage } from '@macontrol/contracts';
import type { ModulePagesContext } from '../../modules/types/mac-module';
import { buildMemoryPage } from './memory-page';
import { buildMemoryAppPage } from './memory-app-page';
import { buildMemoryAppsPage } from './memory-apps-page';
import { buildMemorySystemPage } from './memory-system-page';
import { buildMemoryGroupPage } from './memory-group-page';
import { buildMemoryHistoryPage } from './memory-history-page';
import { buildMemorySettingsPage } from './memory-settings-page';

export function buildMemoryLayout(ctx: ModulePagesContext): UiPage[] {
  return [buildMemoryPage(ctx), buildMemoryAppPage(), buildMemoryGroupPage(), buildMemorySystemPage(), buildMemoryAppsPage(ctx), buildMemoryHistoryPage(), buildMemorySettingsPage(ctx)];
}
