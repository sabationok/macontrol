import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Subject } from 'rxjs';
import type { UiChart, UiChartPoint } from '@macontrol/contracts';
import { statsPeriodWindow } from '../stats';
import type { LiveChartSpec } from './types/live-chart.types';
import { setTreePath, type StateTree } from './helpers/state-tree';

/** Як часто перераховувати точки графіків: поточний бакет росте, решта вікна стоїть. */
const LIVE_CHARTS_TICK_MS = 60_000;

/** Шлях точок графіка в AppState: `<модуль>.charts.<ключ>` (`moduleId` — гілка модуля, `ModuleManifest.stateKey ?? id`). */
export function chartStatePath(moduleId: string, key: string): string {
  return `${moduleId}.charts.${key}`;
}

/** Шлях значень підсумку в AppState: `<модуль>.view.summary.<id>` (поки `live()` модуля лежить у `view`). */
export function summaryStatePath(moduleId: string, id: string): `${string}.view.summary.${string}` {
  return `${moduleId}.view.summary.${id}`;
}

/** Значення «Підсумку» сторінки статистики за поточне вікно: id рядка → значення. */
export type LiveSummary = () => Record<string, unknown>;

/**
 * Точки графіків сторінок у AppState (`<модуль>.charts`). Статичне збирання сторінок реєструє кожен графік раз (вузол без
 * точок, з `bind` на свій шлях); тут вони рахуються раз на тік і на `refresh()` модуля, а клієнти отримують їх патчем
 * стейту, як і решту значень. Сторінка заради точок не перезбирається.
 */
@Injectable()
export class LiveChartsService implements OnModuleInit, OnModuleDestroy {
  /** Точки змінились: AppState забирає `state()`. */
  readonly changed$ = new Subject<void>();
  private readonly _specs = new Map<string, Map<string, LiveChartSpec>>();
  private _points: Record<string, Record<string, UiChartPoint[]>> = {};
  private readonly _summarySpecs = new Map<string, Map<string, LiveSummary>>();
  /** Підсумки за модулем: лягають у `<модуль>.view.summary` (ModulesService.moduleBranch). */
  private _summaries: Record<string, StateTree> = {};
  private _timer?: NodeJS.Timeout;

  onModuleInit() {
    this._timer = setInterval(() => this.refresh(), LIVE_CHARTS_TICK_MS);
    this._timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this._timer);
  }

  /** Вузол графіка для статичної сторінки: без точок, точки — зі стейту за `chartStatePath`. */
  register(moduleId: string, { period, points, key, ...node }: LiveChartSpec): UiChart {
    const stateKey = key ?? node.id;
    const own = this._specs.get(moduleId) ?? new Map<string, LiveChartSpec>();
    own.set(stateKey, { period, points, ...node });
    this._specs.set(moduleId, own);
    const window = statsPeriodWindow(period, new Date());
    return { ...node, type: 'chart', unit: window.unit, points: [], bind: { props: { points: chartStatePath(moduleId, stateKey) } } };
  }

  /**
   * Підсумок сторінки статистики (суми графіків за вікно): рахується разом з точками, раз на тік і на `refresh()`.
   * Повертає шлях, до якого сторінка прив'язує рядки (`<шлях>.<id рядка>`).
   */
  registerSummary(moduleId: string, id: string, compute: LiveSummary): `${string}.view.summary.${string}` {
    const own = this._summarySpecs.get(moduleId) ?? new Map<string, LiveSummary>();
    own.set(id, compute);
    this._summarySpecs.set(moduleId, own);
    return summaryStatePath(moduleId, id);
  }

  /** `<модуль>.view.summary`: підсумки сторінок статистики модуля, вкладені за сегментами id (крапка в шляху — завжди вкладеність); null — у модуля їх немає. */
  summaries(moduleId: string): StateTree | null {
    if (!this._summarySpecs.has(moduleId)) return null;
    if (!this._summaries[moduleId]) this._compute(moduleId);
    return this._summaries[moduleId] ?? null;
  }

  /** `<модуль>.charts` AppState: точки графіків модуля за ключем графіка; null — графіків немає (рахується ліниво). */
  charts(moduleId: string): Record<string, UiChartPoint[]> | null {
    if (Object.keys(this._points).length === 0 && this._specs.size > 0) this._compute();
    return this._points[moduleId] ?? null;
  }

  /** Перерахувати точки (усіх модулів чи одного, коли його дані змінились). */
  refresh(moduleId?: string) {
    this._compute(moduleId);
    this.changed$.next();
  }

  private _compute(moduleId?: string, now = new Date()) {
    const next = { ...this._points };
    for (const [module, specs] of this._specs) {
      if (moduleId && module !== moduleId) continue;
      const own: Record<string, UiChartPoint[]> = {};
      for (const [id, spec] of specs) own[id] = spec.points(statsPeriodWindow(spec.period, now));
      next[module] = own;
    }
    this._points = next;
    const summaries = { ...this._summaries };
    for (const [module, specs] of this._summarySpecs) {
      if (moduleId && module !== moduleId) continue;
      const tree: StateTree = {};
      for (const [id, compute] of specs) setTreePath(tree, id, compute());
      summaries[module] = tree;
    }
    this._summaries = summaries;
  }
}
