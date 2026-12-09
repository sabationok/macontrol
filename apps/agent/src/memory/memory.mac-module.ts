import { Injectable } from '@nestjs/common';
import type { LiveValue, UiPage, UiStatusBadge } from '@macontrol/contracts';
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
import { buildMemoryPage, memoryTopLive } from './pages/memory-page';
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

  /**
   * Програми, для яких зібрано сторінку (набір на старті). TODO(cleanup): прибрати, коли сторінка програми стане
   * шаблоном (`UiPage.params`), який уміють web і Mac: тоді перехід є з кожної картки.
   */
  private readonly _appPages = new Set<string>();

  constructor(private readonly _memory: MemoryService) {}

  /** /status → `memory`: тиск, зайнято і своп. */
  status(): StatusFields | null {
    const { sample } = this._memory.view();
    if (!sample) return null;
    return { pressure: sample.pressure, used: formatGb(sample.usedBytes), swap: formatGb(sample.swapUsedBytes) };
  }

  pages(ctx: ModuleContext): UiPage[] {
    const top = this._memory.top();
    for (const app of top) this._appPages.add(app.key);
    const groupPages = top.flatMap((app) => app.groups.filter(memoryGroupOpenable).map((group) => buildMemoryGroupPage(app, group)));
    const close = this._memory.closePolicy();
    return [buildMemoryPage(ctx), ...top.map((app) => buildMemoryAppPage(app, close)), ...groupPages, buildMemoryHistoryPage(), buildMemorySettingsPage(ctx)];
  }

  live(): Record<string, LiveValue> {
    const live = memoryLive(this._memory.view());
    const apps = live.apps as Record<string, { status: UiStatusBadge; comment: string; stats?: LiveValue }>;
    // Графік «Статистика» — лише програмам, у яких є сторінка (порахований з кешем на хвилину).
    for (const key of this._appPages) if (apps[key]) apps[key].stats = this._memory.appStats(key) as unknown as LiveValue;
    // Заміру ще немає (воркер не прислав або замір застарів): `top: null`, і списки показують `missing`, не «Немає даних».
    const top = this._memory.view().sample ? memoryTopLive(this._memory.top(), (key) => apps[key] ?? {}, (key) => this._appPages.has(key), this._memory.closePolicy(), this._memory.topFilter()) : null;
    return { ...live, top };
  }

  get liveChanged$() {
    return this._memory.changed$.asObservable();
  }
}
