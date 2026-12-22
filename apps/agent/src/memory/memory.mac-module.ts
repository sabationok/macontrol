import { Injectable } from '@nestjs/common';
import type { ModuleManifest, ModuleDictionaries, StatusFields } from '../modules/types/module-manifest';
import type { ModuleDataSource } from '../modules/types/module-data';
import { MEMORY_DATA, MEMORY_MODULE } from './constants/memory';
import { MEMORY_NOTIFICATIONS } from './constants/memory-notifications';
import { MEMORY_SETTING, MEMORY_SETTINGS } from './constants/memory-settings';
import { formatGb } from './helpers/format-gb';
import { memoryAppParts, memoryEventsValue, memoryGroupParts, memoryCpuFlags, memoryNames, memoryOverviewParts, memoryPart } from './helpers/memory-data';
import { memoryRaw } from './helpers/memory-view';
import { MEMORY_APP_DICT } from './pages/memory-app-page';
import { memoryCloseAction } from './helpers/memory-top';
import { MemoryService } from './services/memory';
import { buildMemoryLayout } from './pages';

/**
 * Модуль «Ресурси» (id `memory`): тиск на памʼять, своп, процесор, хто найбільше їсть, і коли про це попереджати. Сам нічого не закриває:
 * лише кнопка «Закрити…» власника, яку виконує воркер.
 */
@Injectable()
export class MemoryMacModule implements ModuleManifest {
  readonly id = MEMORY_MODULE;
  readonly title = 'Ресурси';
  readonly description = 'Памʼять і процесор: тиск, своп і програми, що їдять найбільше. Попереджає в месенджери і дає закрити програму.';
  readonly icon = { symbol: 'memorychip', tone: 'yellow' } as const;
  readonly permissions: ModuleManifest['permissions'] = [];
  readonly settings = MEMORY_SETTINGS;
  readonly notifications = MEMORY_NOTIFICATIONS;

  constructor(private readonly _memory: MemoryService) {}

  onSettingChanged(key: string) {
    if (key === MEMORY_SETTING.planEnabled || key === MEMORY_SETTING.planWatch) this._memory.configureTracking();
  }

  /** /status → `memory`: тиск, зайнято і своп. */
  status(): StatusFields | null {
    const { sample } = this._memory.view();
    if (!sample) return null;
    return { pressure: sample.pressure, used: formatGb(sample.usedBytes), swap: formatGb(sample.swapUsedBytes) };
  }

  readonly layout = buildMemoryLayout;

  /** `memory.app.<key>`: «Закрити…» сторінки програми — лише програмам, які можна закрити (не MaControl, є бандл). */
  dicts(): ModuleDictionaries {
    const close = this._memory.closePolicy();
    const actions: NonNullable<ModuleDictionaries['actions']> = {};
    for (const app of this._memory.top()) {
      if (!app.self && app.bundlePath !== null) actions[MEMORY_APP_DICT(app.key)] = [memoryCloseAction(app, close)];
    }
    return { actions };
  }

  /** `memory.live`: сирий тиск. */
  live(): Record<string, unknown> {
    return memoryRaw(this._memory.view());
  }

  /** `memory.view`: лише назви програм і груп для заголовків сторінок-шаблонів; чисел тут немає. */
  view(): Record<string, unknown> {
    const view = this._memory.view();
    return { names: memoryNames(view), cpu: memoryCpuFlags(view) };
  }

  /** Цифри, графіки й списки не стейт: сторінки просять їх за запитом (`GET api/ui/data/memory.<name>`). */
  readonly data: ModuleDataSource[] = [
    { name: MEMORY_DATA.overview, scope: 'all', build: (query) => memoryPart(memoryOverviewParts({ view: this._memory.view(), close: this._memory.closePolicy(), filter: this._memory.topFilter(), totalStats: () => this._memory.totalStats(), cpuStats: () => this._memory.cpuStats(), swapStats: () => this._memory.swapStats() }), query) },
    {
      name: MEMORY_DATA.app,
      scope: 'all',
      build: (query) => {
        const parts = memoryAppParts(this._memory.view(), query, Date.now(), (key, now) => this._memory.appStats(key, now), (key, now) => this._memory.appCpuStats(key, now));
        return parts ? memoryPart(parts, query) : null;
      },
    },
    {
      name: MEMORY_DATA.group,
      scope: 'all',
      build: (query) => {
        const now = Date.now();
        const parts = memoryGroupParts(this._memory.view(), query, now, (appKey, groupKey, at) => this._memory.groupStats(appKey, groupKey, at), (appKey, groupKey, rowId) => this._memory.rowTrend(appKey, groupKey, rowId, now));
        return parts ? memoryPart(parts, query) : null;
      },
    },
    { name: MEMORY_DATA.events, scope: 'all', build: () => memoryEventsValue(this._memory.view()) },
  ];

  get liveChanged$() {
    return this._memory.changed$.asObservable();
  }
}
