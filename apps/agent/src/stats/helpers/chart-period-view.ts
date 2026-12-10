import type { UiChartInsight, UiChartMetric, UiChartPoint, UiChartView } from '@macontrol/contracts';
import { dayTimeLabel } from '../../memory/helpers/day-time-label';

/** Як рахувати період графіка однієї серії: формат чисел, що вважати стрибком, які метрики показати. */
export interface ChartPeriodOptions {
  unit: UiChartView['unit'];
  /** Число з одиницею («5,2 ГБ», «120 МБ»). */
  format: (value: number) => string;
  /** Стрибок: стовпчик щонайменше в `ratio` разів вищий за середнє і на `minJump` вищий за попередній. */
  spike: { ratio: number; minJump: number };
  /** Чим назвати розмір бакета в інсайті: «за хв», «за год». */
  per: string;
  /** Підпис середнього під графіком і в метриках («Середнє», «Середнє / год»). */
  averageLabel: string;
  /** Метрики понад середнє / пік / мінімум / стрибки: наприклад «За тиждень». */
  extra?: UiChartMetric[];
  /** Без мінімуму (для трафіку він завжди нуль). */
  noMin?: boolean;
  /** Найбільше інсайтів. */
  insights?: number;
  empty?: string;
  /** Бакети після цього часу (решта дня наперед) у середнє й мінімум не входять. */
  now?: Date;
}

/**
 * Точки періоду → вигляд графіка: червоні стрибки (`mark`), пунктир середнього, метрики за цей період і інсайти —
 * останні стрибки. Нулі на початку (ще не було замірів) у середнє й мінімум не входять.
 */
export function chartPeriodView(points: UiChartPoint[], options: ChartPeriodOptions): UiChartView {
  const until = options.now?.getTime() ?? Number.POSITIVE_INFINITY;
  const past = points.filter((point) => Date.parse(point.start) <= until);
  const firstSeen = past.findIndex((point) => point.value > 0);
  const seen = firstSeen < 0 ? [] : past.slice(firstSeen);
  if (!seen.length) return { unit: options.unit, points, metrics: [], insights: [], ...(options.empty ? { empty: options.empty } : {}) };
  const values = seen.map((point) => point.value);
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  const peak = Math.max(...values);
  const min = Math.min(...values);
  const spikes: { point: UiChartPoint; jump: number }[] = [];
  const marked = points.map((point, index) => {
    const prev = index > 0 ? points[index - 1].value : point.value;
    const jump = point.value - prev;
    const spike = point.value >= average * options.spike.ratio && jump >= options.spike.minJump;
    if (spike) spikes.push({ point, jump });
    return spike ? { ...point, mark: true } : point;
  });
  const metrics: UiChartMetric[] = [
    { label: options.averageLabel, value: options.format(average) },
    { label: 'Пік', value: options.format(peak) },
    ...(options.noMin ? [] : [{ label: 'Мінімум', value: options.format(min) }]),
    ...(options.extra ?? []),
    { label: 'Стрибків', value: String(spikes.length) },
  ];
  const insights: UiChartInsight[] = spikes
    .slice(-(options.insights ?? 3))
    .reverse()
    .map(({ point, jump }) => ({ id: point.start, title: `${dayTimeLabel(point.start)} · стрибок`, text: `+${options.format(jump)} ${options.per}`, tone: 'red' }));
  return { unit: options.unit, points: marked, average: { value: average, label: options.averageLabel.toLowerCase() }, metrics, insights };
}
