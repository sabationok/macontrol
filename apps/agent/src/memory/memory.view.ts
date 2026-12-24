import { Injectable } from '@nestjs/common';
import type { Observable } from 'rxjs';
import type { UiDataQuery, UiPage } from '@macontrol/contracts';
import { UiModuleView } from '../modules/declarations';
import type { ModuleContext, ModuleDictionaries, ModulePagesContext } from '../modules/types/module-manifest';
import { MEMORY_DATA } from './constants/memory';
import { MEMORY_SETTING } from './constants/memory-settings';
import { memoryAppParts, memoryEventsValue, memoryGroupParts, memoryCpuFlags, memoryNames, memoryOverviewParts, memoryPart } from './helpers/memory-data';
import { memoryRaw } from './helpers/memory-view';
import { memoryCloseAction } from './helpers/memory-top';
import { MemoryDataSource, MemoryUiModule } from './memory.decorators';
import { buildMemoryLayout } from './pages';
import { MEMORY_APP_DICT } from './pages/memory-app-page';
import { MemoryService } from './services/memory';

/**
 * Модуль «Ресурси» (id `memory`): тиск на памʼять, своп, процесор, хто найбільше їсть, і коли про це попереджати. Сам нічого не закриває:
 * лише кнопка «Закрити…» власника, яку виконує воркер.
 */
@MemoryUiModule({
  title: 'Ресурси',
  description: 'Памʼять і процесор: тиск, своп і програми, що їдять найбільше. Попереджає в месенджери і дає закрити програму.',
  icon: { symbol: 'memorychip', tone: 'yellow' },
})
@Injectable()
export class MemoryView extends UiModuleView {
  override readonly liveChanged$: Observable<void>;

  constructor(private readonly _memory: MemoryService) {
    super();
    this.liveChanged$ = this._memory.changed$.asObservable();
  }

  override onSettingChanged(key: string) {
    if (key === MEMORY_SETTING.planEnabled || key === MEMORY_SETTING.planWatch) this._memory.configureTracking();
  }

  override layout(ctx: ModulePagesContext): UiPage[] {
    return buildMemoryLayout(ctx);
  }

  /** `memory.app.<key>`: «Закрити…» сторінки програми — лише програмам, які можна закрити (не MaControl, є бандл). */
  override dicts(_ctx?: ModuleContext): ModuleDictionaries {
    const close = this._memory.closePolicy();
    const actions: NonNullable<ModuleDictionaries['actions']> = {};
    for (const app of this._memory.top()) {
      if (!app.self && app.bundlePath !== null) actions[MEMORY_APP_DICT(app.key)] = [memoryCloseAction(app, close)];
    }
    return { actions };
  }

  /** `memory.live`: сирий тиск. */
  override live(): Record<string, unknown> {
    return memoryRaw(this._memory.view());
  }

  /** `memory.view`: лише назви програм і груп для заголовків сторінок-шаблонів; чисел тут немає. */
  override view(): Record<string, unknown> {
    const view = this._memory.view();
    return { names: memoryNames(view), cpu: memoryCpuFlags(view) };
  }

  /** Цифри, графіки й списки не стейт: сторінки просять їх за запитом (`GET api/ui/data/memory.<name>`). */
  @MemoryDataSource(MEMORY_DATA.overview)
  overview(query: UiDataQuery) {
    return memoryPart(memoryOverviewParts({ view: this._memory.view(), close: this._memory.closePolicy(), filter: this._memory.topFilter(), totalStats: () => this._memory.totalStats(), cpuStats: () => this._memory.cpuStats(), swapStats: () => this._memory.swapStats() }), query);
  }

  @MemoryDataSource(MEMORY_DATA.app)
  app(query: UiDataQuery) {
    const parts = memoryAppParts(this._memory.view(), query, Date.now(), (key, now) => this._memory.appStats(key, now), (key, now) => this._memory.appCpuStats(key, now));
    return parts ? memoryPart(parts, query) : null;
  }

  @MemoryDataSource(MEMORY_DATA.group)
  group(query: UiDataQuery) {
    const now = Date.now();
    const parts = memoryGroupParts(this._memory.view(), query, now, (appKey, groupKey, at) => this._memory.groupStats(appKey, groupKey, at), (appKey, groupKey, rowId) => this._memory.rowTrend(appKey, groupKey, rowId, now));
    return parts ? memoryPart(parts, query) : null;
  }

  @MemoryDataSource(MEMORY_DATA.events)
  events() {
    return memoryEventsValue(this._memory.view());
  }
}
