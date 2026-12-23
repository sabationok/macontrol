import type { UiPage } from '@macontrol/contracts';
import type { ModulePagesContext } from '../../modules/types/module-manifest';
import { buildMemoryPage } from './memory-page';
import { MEMORY_RESOURCE_KINDS } from '../constants/memory';
import { buildMemoryResourcePage } from './memory-resource-page';
import { buildMemoryAppPage } from './memory-app-page';
import { buildMemoryAppsPage } from './memory-apps-page';
import { buildMemorySystemPage } from './memory-system-page';
import { buildMemoryOthersPage } from './memory-others-page';
import { buildMemoryGroupPage } from './memory-group-page';
import { buildMemoryHistoryPage } from './memory-history-page';
import { buildMemorySettingsPage } from './memory-settings-page';

export function buildMemoryLayout(ctx: ModulePagesContext): UiPage[] {
  return [buildMemoryPage(ctx), ...MEMORY_RESOURCE_KINDS.map((kind) => buildMemoryResourcePage(kind, ctx)), buildMemoryAppPage(), buildMemoryGroupPage(), buildMemorySystemPage(), buildMemoryOthersPage(), buildMemoryAppsPage(ctx), buildMemoryHistoryPage(), buildMemorySettingsPage(ctx)];
}
