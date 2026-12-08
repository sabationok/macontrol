import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { UiLayoutRequest } from '@macontrol/contracts';
import { BindNode } from '@my-nestjs-kit/nodes';
import { Subscription } from 'rxjs';
import { MacBridgeService } from '../mac-bridge/services/mac-bridge.service';
import { TRANSPORT_HOST } from '../transports/transports.service';
import { DOCK_PAGE_ID } from './constants/dock-page';
import { powerSourceOf } from './helpers/setting-power';
import { LiveChartsService } from './live-charts.service';
import { AUTO_REFRESH_PAGES_KEY } from './mac/constants/mac-settings';
import { ModulesService } from './modules.service';
import type { LiveChartRegistry } from './types/live-chart.types';

/** Скільки останніх відкритих сторінок стежать за оновленням: аппка тримає їх у кеші, решта звіряється `ifRev` при переході. */
const WATCHED_PAGES = 4;

/**
 * SwiftUI-рендерер Mac-аппки (scope mac). Сторінки сервер не шле сам: лише відповідає на `layout.get`. Коли структура
 * відкритої сторінки змінилась (`structureChanged$`), аппка отримує подію `layout.updated` і тягне сторінку сама
 * (одразу, якщо `autoRefreshPages`, або по кліку). Живі значення йдуть стейтом (`state.patch`), не сторінками.
 * Індекс роутів (shell) шлеться, коли змінився його `rev`. Натискання з аппки виконуються як дії з джерелом mac.
 */
@Injectable()
@BindNode({ bindings: [{ host: TRANSPORT_HOST, key: 'mac' }] })
export class MacUiListener implements OnModuleInit, OnModuleDestroy {
  private readonly _logger = new Logger(MacUiListener.name);
  private readonly _subscriptions: Subscription[] = [];
  private _shellRev = '';
  /** Відкриті сторінки (останні в кінці) → `rev`, який аппка отримала у відповідь на `layout.get`. */
  private readonly _watched = new Map<string, string>();
  /** Сторінка → `rev`, про який аппці вже сказали `layout.updated` (щоб не повторювати подію). */
  private readonly _announced = new Map<string, string>();
  /** Графіки кожної відкритої сторінки (id рядка → опис) з її останнього збирання. */
  private readonly _charts = new Map<string, LiveChartRegistry>();
  /** Сторінки окремих вікон (`window`) з останнього індексу: як і меню Dock, не витісняються, поки аппка жива. */
  private _windowPages = new Set<string>();

  /** Транспорт `mac` для сторінки Агента (вузол хоста `transport`). */
  readonly id = 'mac' as const;
  readonly title = 'Mac';
  readonly icon = { symbol: 'macbook', tone: 'accent' as const };

  constructor(
    private readonly _bridge: MacBridgeService,
    private readonly _modules: ModulesService,
    private readonly _liveCharts: LiveChartsService,
  ) {}

  status() {
    return { online: this._bridge.state !== null, hint: this._bridge.state?.host ?? 'Аппка мовчить' };
  }

  onModuleInit() {
    this._subscriptions.push(
      this._bridge.events$.subscribe((event) => void this._apply(event)),
      this._bridge.layoutRequests$.subscribe((request) =>
        this._open(request).catch((error: Error) => this._logger.warn(`layout.get failed: ${error.message}`)),
      ),
      this._modules.structureChanged$.subscribe(() => void this._check()),
    );
    void this._check();
  }

  onModuleDestroy() {
    this._subscriptions.forEach((subscription) => subscription.unsubscribe());
  }

  private async _apply(event: Parameters<ModulesService['dispatch']>[0]) {
    try {
      await this._modules.dispatch(event, 'mac');
    } catch (error) {
      this._logger.warn(`event from Mac rejected: ${(error as Error).message}`);
    }
  }

  /** `layout.get`: сторінка або `notModified`; сторінка стає відкритою (за нею стежать). */
  private async _open({ pageId, ifRev }: UiLayoutRequest) {
    this._watched.delete(pageId);
    // Меню Dock не витісняється: аппка будує його з цієї сторінки в будь-який момент правого кліку. Сторінка
    // окремого вікна теж: вікно може стояти відкритим, поки в головному переходять сторінками.
    const evictable = (id: string) => id !== DOCK_PAGE_ID && !this._windowPages.has(id);
    this._watched.set(pageId, ifRev ?? '');
    while ([...this._watched.keys()].filter(evictable).length > WATCHED_PAGES) {
      const oldest = [...this._watched.keys()].find(evictable) as string;
      this._watched.delete(oldest);
      this._announced.delete(oldest);
      this._charts.delete(oldest);
    }
    const page = await this._build(pageId);
    if (!page) return;
    this._watched.set(pageId, page.rev);
    this._announced.delete(pageId);
    if (page.rev === ifRev) this._bridge.sendPageNotModified(pageId, page.rev);
    else this._bridge.sendPage(page);
  }

  /** Структура могла змінитись: новий індекс роутів — аппці; відкритим сторінкам з новим `rev` — лише подія. */
  private async _check() {
    const shell = await this._modules.buildShell('mac');
    this._windowPages = new Set(shell.pages.filter((page) => page.window).map((page) => page.id));
    if (shell.rev !== this._shellRev) {
      this._shellRev = shell.rev;
      this._bridge.sendShell(shell);
    }
    const auto = this._modules.settingFor('system', AUTO_REFRESH_PAGES_KEY, powerSourceOf(this._bridge.state)) === true;
    for (const pageId of [...this._watched.keys()]) {
      const page = await this._build(pageId);
      if (!page) continue;
      if (page.rev === this._watched.get(pageId) || page.rev === this._announced.get(pageId)) continue;
      this._announced.set(pageId, page.rev);
      this._bridge.sendLayoutUpdated({ pageId, rev: page.rev, auto });
    }
  }

  /** Збирає сторінку (scope mac) і оновлює реєстр live-графіків; немає сторінки — `notFound` і вона забувається. */
  private async _build(pageId: string) {
    const charts: LiveChartRegistry = new Map();
    const page = await this._modules.buildPage(pageId, 'mac', charts);
    if (!page) {
      this._watched.delete(pageId);
      this._announced.delete(pageId);
      this._charts.delete(pageId);
      this._bridge.sendPageNotFound(pageId);
    } else {
      this._charts.set(pageId, charts);
    }
    this._liveCharts.replace(new Map([...this._charts.values()].flatMap((registry) => [...registry])));
    return page;
  }
}
