import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Subject } from 'rxjs';
import type { AppState, UiChart, UiChartPoint } from '@macontrol/contracts';
import { statsPeriodWindow } from '../stats';
import type { LiveChartSpec } from './types/live-chart.types';

/** Як часто перераховувати точки графіків: поточний бакет росте, решта вікна стоїть. */
const LIVE_CHARTS_TICK_MS = 60_000;

/** Шлях точок графіка в AppState: `charts.<модуль>.<вузол>`. */
export function chartStatePath(moduleId: string, nodeId: string): string {
  return `charts.${moduleId}.${nodeId}`;
}

/**
 * Точки графіків сторінок у AppState (`charts`). Статичне збирання сторінок реєструє кожен графік раз (вузол без
 * точок, з `bind` на свій шлях); тут вони рахуються раз на тік і на `refresh()` модуля, а клієнти отримують їх патчем
 * стейту, як і решту значень. Сторінка заради точок не перезбирається.
 */
@Injectable()
export class LiveChartsService implements OnModuleInit, OnModuleDestroy {
  /** Точки змінились: AppState забирає `state()`. */
  readonly changed$ = new Subject<void>();
  private readonly _specs = new Map<string, Map<string, LiveChartSpec>>();
  private _points: NonNullable<AppState['charts']> = {};
  private _timer?: NodeJS.Timeout;

  onModuleInit() {
    this._timer = setInterval(() => this.refresh(), LIVE_CHARTS_TICK_MS);
    this._timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this._timer);
  }

  /** Вузол графіка для статичної сторінки: без точок, точки — зі стейту за `chartStatePath`. */
  register(moduleId: string, { period, points, ...node }: LiveChartSpec): UiChart {
    const own = this._specs.get(moduleId) ?? new Map<string, LiveChartSpec>();
    own.set(node.id, { period, points, ...node });
    this._specs.set(moduleId, own);
    const window = statsPeriodWindow(period, new Date());
    return { ...node, type: 'chart', unit: window.unit, points: [], bind: { props: { points: chartStatePath(moduleId, node.id) } } };
  }

  /** Гілка `charts` AppState (рахується ліниво при першому зверненні). */
  state(): NonNullable<AppState['charts']> {
    if (Object.keys(this._points).length === 0 && this._specs.size > 0) this._compute();
    return this._points;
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
  }
}
