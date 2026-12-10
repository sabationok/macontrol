import { Injectable } from '@nestjs/common';
import type { AppDicts, LiveValue, UiPage, UiStatusBadge } from '@macontrol/contracts';
import type { MacModule, ModuleContext, StatusFields } from '../modules/types/mac-module';
import { MEMORY_MODULE } from './constants/memory';
import { MEMORY_NOTIFICATIONS } from './constants/memory-notifications';
import { MEMORY_SETTINGS } from './constants/memory-settings';
import { formatGb } from './helpers/format-gb';
import { memoryLive } from './helpers/memory-live';
import { MEMORY_APP_DICT, buildMemoryAppPage } from './pages/memory-app-page';
import { buildMemoryGroupPage } from './pages/memory-group-page';
import { buildMemoryHistoryPage } from './pages/memory-history-page';
import { buildMemoryPage, memoryCloseAction, memoryTopLive } from './pages/memory-page';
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

  /** Сторінки програми й групи — шаблони з параметрами роуту: від заміру не залежать, збираються раз. */
  pages(ctx: ModuleContext): UiPage[] {
    return [buildMemoryPage(ctx), buildMemoryAppPage(), buildMemoryGroupPage(), buildMemoryHistoryPage(), buildMemorySettingsPage(ctx)];
  }

  /** `memory.app.<key>`: «Закрити…» сторінки програми — лише програмам, які можна закрити (не MaControl, є бандл). */
  dicts(): Partial<AppDicts> {
    const close = this._memory.closePolicy();
    const actions: AppDicts['actions'] = {};
    for (const app of this._memory.top()) {
      if (!app.self && app.bundlePath !== null) actions[MEMORY_APP_DICT(app.key)] = [memoryCloseAction(app, close)];
    }
    return { actions };
  }

  live(): Record<string, LiveValue> {
    const live = memoryLive(this._memory.view());
    const apps = live.apps as Record<string, { status: UiStatusBadge; comment: string; stats?: LiveValue }>;
    // Графік «Статистика» сторінки програми (порахований з кешем на хвилину): у кожної програми списку.
    for (const key of Object.keys(apps)) apps[key].stats = this._memory.appStats(key) as unknown as LiveValue;
    // Заміру ще немає (воркер не прислав або замір застарів): `top: null`, і списки показують `missing`, не «Немає даних».
    const top = this._memory.view().sample ? memoryTopLive(this._memory.top(), (key) => apps[key] ?? {}, this._memory.closePolicy(), this._memory.topFilter()) : null;
    return { ...live, top };
  }

  get liveChanged$() {
    return this._memory.changed$.asObservable();
  }
}
