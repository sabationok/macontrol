import { Injectable } from '@nestjs/common';
import type { LiveValue, UiPage } from '@macontrol/contracts';
import type { MacModule, ModuleContext, StatusFields } from '../modules/types/mac-module';
import { MEMORY_MODULE } from './constants/memory';
import { MEMORY_NOTIFICATIONS } from './constants/memory-notifications';
import { MEMORY_SETTINGS } from './constants/memory-settings';
import { formatGb } from './helpers/format-gb';
import { memoryLive } from './helpers/memory-live';
import { buildMemoryAppPage } from './pages/memory-app-page';
import { buildMemoryGroupPage } from './pages/memory-group-page';
import { memoryGroupOpenable } from './helpers/memory-group-live';
import { buildMemoryHistoryPage } from './pages/memory-history-page';
import { buildMemoryPage } from './pages/memory-page';
import { buildMemorySettingsPage } from './pages/memory-settings-page';
import { MemoryService } from './services/memory';

/**
 * Модуль «Памʼять»: тиск на памʼять, своп, хто найбільше їсть, і коли про це попереджати. Сам нічого не закриває:
 * лише кнопка «Закрити…» власника, яку виконує воркер.
 */
@Injectable()
export class MemoryMacModule implements MacModule {
  readonly id = MEMORY_MODULE;
  readonly title = 'Памʼять';
  readonly description = 'Тиск на памʼять, своп і програми, що їдять найбільше. Попереджає в месенджери і дає закрити програму.';
  readonly icon = { symbol: 'memorychip', tone: 'yellow' } as const;
  readonly permissions: MacModule['permissions'] = [];
  readonly settings = MEMORY_SETTINGS;
  readonly notifications = MEMORY_NOTIFICATIONS;

  constructor(private readonly _memory: MemoryService) {}

  /** /status → `memory`: тиск, зайнято і своп. */
  status(): StatusFields | null {
    const { sample } = this._memory.view();
    if (!sample) return null;
    return { pressure: sample.pressure, used: formatGb(sample.usedBytes), swap: formatGb(sample.swapUsedBytes) };
  }

  pages(ctx: ModuleContext): UiPage[] {
    const top = this._memory.top();
    const groupPages = top.flatMap((app) => app.groups.filter(memoryGroupOpenable).map((group) => buildMemoryGroupPage(app, group)));
    return [buildMemoryPage(top), ...top.map(buildMemoryAppPage), ...groupPages, buildMemoryHistoryPage(), buildMemorySettingsPage(ctx)];
  }

  live(): Record<string, LiveValue> {
    return memoryLive(this._memory.view());
  }

  get liveChanged$() {
    return this._memory.changed$.asObservable();
  }
}
