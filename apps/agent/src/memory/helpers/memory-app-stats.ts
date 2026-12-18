import { StatGranularity, type UiChartPeriod } from '@macontrol/contracts';
import { chartPeriodView } from '../../stats/helpers/chart-period-view';
import { gaugeChartPoints, statPeriodStart, type StatsService } from '../../stats';
import { formatCpu } from './format-cpu';
import { MEMORY_APP_STAT_NS, MEMORY_GROUP_STAT_NS, MEMORY_TOTAL_SERIES, MEMORY_TOTAL_STAT_NS, memoryGroupSeriesKey } from '../constants/memory';

const GB = 1024 ** 3;
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** «5,2 ГБ». */
const formatGbValue = (gb: number) => `${gb.toLocaleString('uk-UA', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ГБ`;

const PERIODS = [
  { id: 'hour', label: 'Година', granularity: StatGranularity.MINUTE, unit: 'minute', span: HOUR, per: 'за хв' },
  { id: 'day', label: 'День', granularity: StatGranularity.HOUR, unit: 'hour', span: DAY, per: 'за год' },
  { id: 'week', label: 'Тиждень', granularity: StatGranularity.DAY, unit: 'day', span: 7 * DAY, per: 'за день' },
] as const;

/**
 * Графік «Статистика» за три періоди з замірів розміру: середнє
 * в бакеті, ГБ. Стрибок — стовпчик у півтора раза вищий за середнє і на 1 ГБ вищий за попередній.
 */
export function memoryAppStats(stats: StatsService, key: string, now = new Date()): UiChartPeriod[] {
  return memoryStats(stats, MEMORY_APP_STAT_NS, key, now);
}

/** Процесор програми: заміри `cpu` тієї ж серії, що й памʼять, % одного ядра; стрибок — на 25 п. п. вище за попередній. */
export function memoryAppCpuStats(stats: StatsService, key: string, now = new Date()): UiChartPeriod[] {
  return memoryStats(stats, MEMORY_APP_STAT_NS, key, now, { field: 'cpu', scale: 1, format: (value: number) => formatCpu(value) ?? '', minJump: 25 });
}

export function memoryGroupStats(stats: StatsService, appKey: string, groupKey: string, now = new Date()): UiChartPeriod[] {
  return memoryStats(stats, MEMORY_GROUP_STAT_NS, memoryGroupSeriesKey(appKey, groupKey), now);
}

/** Уся памʼять Мака: заміри `used` серії `memory.total` за ті самі три періоди, ГБ. */
export function memoryTotalStats(stats: StatsService, now = new Date()): UiChartPeriod[] {
  return memoryStats(stats, MEMORY_TOTAL_STAT_NS, MEMORY_TOTAL_SERIES, now, { field: 'used' });
}

/** Процесор усього Мака: заміри `cpu` серії `memory.total`, %; стрибок — на 25 п. п. вище за попередній. */
export function memoryCpuTotalStats(stats: StatsService, now = new Date()): UiChartPeriod[] {
  return memoryStats(stats, MEMORY_TOTAL_STAT_NS, MEMORY_TOTAL_SERIES, now, { field: 'cpu', scale: 1, format: (value: number) => formatCpu(value) ?? '', minJump: 25 });
}

/** Своп: заміри `swap.used` серії `memory.total`, ГБ. */
export function memorySwapStats(stats: StatsService, now = new Date()): UiChartPeriod[] {
  return memoryStats(stats, MEMORY_TOTAL_STAT_NS, MEMORY_TOTAL_SERIES, now, { field: 'swap.used' });
}

interface MemoryStatsShape {
  field?: string;
  /** Множник заміру: байти → ГБ за замовчуванням. */
  scale?: number;
  format?: (value: number) => string;
  minJump?: number;
}

function memoryStats(stats: StatsService, namespace: string, seriesKey: string, now: Date, shape: MemoryStatsShape = {}): UiChartPeriod[] {
  const { field = 'bytes', scale = 1 / GB, format = formatGbValue, minJump = 1 } = shape;
  return PERIODS.map((period) => {
    const current = statPeriodStart(now, period.granularity);
    const bucket = period.granularity === StatGranularity.MINUTE ? MIN : period.granularity === StatGranularity.HOUR ? HOUR : DAY;
    const from = new Date(current.getTime() - period.span + bucket);
    const timeline = stats.timeline({ namespace, seriesKey, granularity: period.granularity, from, to: new Date(current.getTime() + bucket) });
    const points = gaugeChartPoints(timeline, field, scale);
    const view = chartPeriodView(points, {
      unit: period.unit,
      format,
      spike: { ratio: 1.5, minJump },
      per: period.per,
      averageLabel: 'Середнє',
      empty: 'За цей період ще немає замірів',
    });
    return { id: period.id, label: period.label, ...view };
  });
}
