import { defineProps } from '@macontrol/contracts';
import type { StatePath, UiChart, UiChartPoint, UiIcon, UiNode, UiPage, UiRow, UiTone } from '@macontrol/contracts';
import { STATS_PAGE_PERIODS, STATS_PERIOD_DEFAULT, statsPeriodWindow, type StatsPagePeriod, type StatsPeriodWindow } from '../../stats';
import type { ModuleContext } from '../types/module-manifest';
import { formatDuration } from './format-duration';

/** Графік сторінки статистики: опис вузла і точки для вікна періоду вкладки. */
export interface StatsPageChart {
  /** Локальний id: вузол стане `<period>.<id>`, ключ стану графіка — `<page>-<id>-<period>`. */
  id: string;
  title: string;
  tone?: UiTone;
  tones?: Record<string, UiTone>;
  format: NonNullable<UiChart['format']>;
  points(window: StatsPeriodWindow): UiChartPoint[];
  /** Сума за період у «Підсумку»: `true` — під назвою графіка, рядок — під цим підписом. */
  total?: boolean | string;
}

/** Секція графіків; `charts` може залежати від вікна (напр. найактивніші модулі за період). */
export interface StatsPageSection {
  id: string;
  title?: string;
  footer?: string;
  charts: StatsPageChart[] | ((window: StatsPeriodWindow) => StatsPageChart[]);
  /** Текст, коли графіків немає. */
  empty?: string;
}

/** Підсумок сторінки: суми графіків з `total` за вікно і (необов'язково) додаткові рядки з них. */
export type StatsPageTotals = Record<string, number>;

export interface StatsPageSpec {
  id: string;
  module: string;
  title: string;
  icon: UiIcon;
  scope?: UiPage['scope'];
  /** Вибір періоду належить клієнту. */
  clientPeriod: true;
  sections: StatsPageSection[];
  /** Додаткові рядки «Підсумку» з сум (за id графіка), напр. «У середньому». Id рядка — локальний: період додається сам. */
  summary?: (totals: StatsPageTotals, window: StatsPeriodWindow) => UiRow[];
  /** Футер «Підсумку»: що саме рахує сторінка. */
  footer?: string;
}

/**
 * Спільний лейаут статистики й трекінгу: прилиплі вкладки періоду (Сьогодні · Дні · Тижні · Місяці).
 * У кожній вкладці — «Підсумок» і секції графіків. Вкладки зібрані всі, тож перемикання
 * миттєве і у вебі; графіки Mac живі (ctx.liveChart). Списки (історія) — окремою сторінкою, не тут.
 */
export function buildStatsPage(ctx: ModuleContext, spec: StatsPageSpec): UiPage {
  return {
    id: spec.id,
    module: spec.module,
    title: spec.title,
    icon: spec.icon,
    group: 'modules',
    ...(spec.scope ? { scope: spec.scope } : {}),
    children: [
      {
        id: 'period',
        type: 'tabs',
        sticky: true,
        label: 'Період',
        // Вкладка періоду — стан вигляду клієнта (owner, 2026-12-10): вузол несе лише початкове значення.
        value: STATS_PERIOD_DEFAULT,
        tabs: STATS_PAGE_PERIODS.map(({ value, label }) => ({ id: value, label, children: periodNodes(ctx, spec, value) })),
      },
    ],
  };
}

/** Рядок «Підсумку»: значення — зі стейту (`<модуль>.view.summary.<сторінка>-<період>.<рядок>`). */
function boundRow(row: UiRow, id: string, path: `${string}.view.summary.${string}`): UiRow {
  return { ...row, id, value: row.value ?? '—', bind: defineProps<UiRow>({ value: `${path}.${row.id}` as StatePath }) };
}

/** Сума точок графіка за вікно; `duration` — словом, інакше числом. */
function totalLabel(format: StatsPageChart['format'], total: number): string {
  return format === 'duration' ? formatDuration(total * 1000) : String(total);
}

function periodNodes(ctx: ModuleContext, spec: StatsPageSpec, period: StatsPagePeriod): UiNode[] {
  const window = statsPeriodWindow(period);
  const totalCharts: StatsPageChart[] = [];
  const sections: UiNode[] = spec.sections.map((section) => {
    // TODO(static-layout): графіки, що залежать від вікна (найактивніші модулі), досі обираються на старті.
    const charts = typeof section.charts === 'function' ? section.charts(window) : section.charts;
    const nodes = charts.map((chart) => {
      const { id, total: _total, points, ...node } = chart;
      if (chart.total) totalCharts.push(chart);
      return ctx.liveChart({ ...node, id: `${period}.${id}`, key: `${spec.id}-${id}-${period}`, period, points });
    });
    return {
      id: `${period}.${section.id}`,
      type: 'section',
      ...(section.title ? { title: section.title } : {}),
      ...(section.footer ? { footer: section.footer } : {}),
      children: nodes.length ? nodes : [{ id: `${period}.${section.id}.empty`, type: 'text', text: section.empty ?? 'Даних немає', tone: 'gray' }],
    };
  });

  // Суми і рядки з них рахуються з точок за поточне вікно щотіку (LiveChartsService), не раз на старті.
  const compute = (): { totals: StatsPageTotals; rows: UiRow[] } => {
    const now = statsPeriodWindow(period);
    const totals: StatsPageTotals = {};
    for (const chart of totalCharts) totals[chart.id] = chart.points(now).reduce((sum, point) => sum + point.value, 0);
    return { totals, rows: spec.summary?.(totals, now) ?? [] };
  };
  const path = ctx.liveSummary(`${spec.id}-${period}`, () => {
    const { totals, rows } = compute();
    return {
      ...Object.fromEntries(totalCharts.map((chart) => [`total-${chart.id}`, totalLabel(chart.format, totals[chart.id])])),
      ...Object.fromEntries(rows.map((row) => [row.id, row.value ?? '—'])),
    };
  });
  const totalRows = totalCharts.map((chart) =>
    boundRow(
      { id: `total-${chart.id}`, type: 'row', label: typeof chart.total === 'string' ? chart.total : chart.title },
      `${period}.total.${chart.id}`,
      path,
    ),
  );
  // Які додаткові рядки є, вирішує `summary` один раз; їхні значення — зі стейту.
  const extra = compute().rows.map((row) => boundRow(row, `${period}.summary.${row.id}`, path));
  const rows = [...totalRows, ...extra];
  const summary: UiNode[] = rows.length
    ? [{ id: `${period}.summary`, type: 'section', title: 'Підсумок', ...(spec.footer ? { footer: spec.footer } : {}), children: rows }]
    : [];
  return [...summary, ...sections];
}
