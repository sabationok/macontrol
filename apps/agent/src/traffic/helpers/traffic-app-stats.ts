import { STAT_SUBJECT_NONE, type StatTimeline, type UiChartPeriod, type UiChartPoint } from '@macontrol/contracts';
import { chartPeriodView } from '../../stats/helpers/chart-period-view';
import { statsPeriodWindow, type StatsService } from '../../stats';
import { MB, TRAFFIC_IN, TRAFFIC_OUT, TRAFFIC_STAT_NS } from '../constants/traffic';
import { formatTrafficBytes } from './format-traffic-bytes';

const PERIODS = [
  { id: 'day', label: 'День', window: 'today', per: 'за год', averageLabel: 'Середнє / год' },
  { id: 'week', label: 'Тиждень', window: 'week', per: 'за день', averageLabel: 'Середнє / день' },
  { id: 'month', label: 'Місяць', window: 'month', per: 'за день', averageLabel: 'Середнє / день' },
] as const;

/** Прийнято + віддано програмою по бакетах (байти). */
function appPoints(timeline: StatTimeline, name: string): UiChartPoint[] {
  return timeline.points.map((point) => {
    const statuses = point.metrics[name] ?? {};
    return { start: point.periodStart, value: (statuses[TRAFFIC_IN] ?? 0) + (statuses[TRAFFIC_OUT] ?? 0) };
  });
}

/**
 * Графік програми «Статистика» за День / Тиждень / Місяць з лічильника трафіку (`traffic.apps`, value — назва
 * програми). Стрибок — бакет удвічі вищий за середнє і на 50 МБ вищий за попередній.
 */
export function trafficAppStats(stats: StatsService, name: string, now = new Date()): UiChartPeriod[] {
  return PERIODS.map((period) => {
    const window = statsPeriodWindow(period.window, now);
    const timeline = stats.timeline({ namespace: TRAFFIC_STAT_NS, subjectType: STAT_SUBJECT_NONE, granularity: window.granularity, from: window.from, to: window.to });
    const points = appPoints(timeline, name);
    const total = points.reduce((sum, point) => sum + point.value, 0);
    const view = chartPeriodView(points, {
      unit: window.unit,
      format: formatTrafficBytes,
      spike: { ratio: 2, minJump: 50 * MB },
      per: period.per,
      averageLabel: period.averageLabel,
      extra: [{ label: 'Разом', value: formatTrafficBytes(total) }],
      noMin: true,
      now,
      empty: 'За цей період програма нічого не передала',
    });
    return { id: period.id, label: period.label, ...view };
  });
}
