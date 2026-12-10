import 'server-only';
import type { UiChart, UiChartPoint, UiNodeRow, UiPageLayout } from '@macontrol/contracts';

/**
 * Генератор даних графіків для stage preview (owner, 2026-12-08: «генератор даних для preview»). Знімок dev застиглий,
 * тож без нього графіки стоять. Сервер Vercel перед віддачею сторінки знімка переписує точки кожного вузла `chart`:
 * та сама одиниця, кількість стовпчиків і серії, що в знімку, але вікно рухається з часом, а значення — з генератора.
 *
 * Значення детерміновані: залежать лише від id графіка, серії й початку бакета, тож усі відкриття бачать ті самі числа
 * без запису в сховище (він нічого б не додав: кеш чистої функції). Минулі стовпчики не змінюються, поточний
 * міняється раз на `TICK_MS`: лічильники ростуть із часом бакета, датчики (відсотки, байти) коливаються.
 */
export const TICK_MS = 10_000;

const UNIT_MS: Record<UiChart['unit'], number> = {
  minute: 60_000,
  hour: 3_600_000,
  day: 86_400_000,
  week: 7 * 86_400_000,
  month: 30 * 86_400_000,
};

const DEFAULT_BUCKETS: Record<UiChart['unit'], number> = { minute: 60, hour: 24, day: 30, week: 12, month: 12 };

/** Тип значень: лічильники накопичуються за бакет, решта — стан у моменті. */
const CUMULATIVE = new Set<UiChart['format']>(['count', 'duration', undefined]);

/** FNV-1a → [0, 1). */
function hash01(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) / 0x1_0000_0000;
}

/** Плавний шум: сусідні бакети схожі, як у справжніх даних. */
function smooth(seed: string, index: number): number {
  return (hash01(`${seed}:${index - 1}`) + 2 * hash01(`${seed}:${index}`) + hash01(`${seed}:${index + 1}`)) / 4;
}

function defaultBase(chart: UiChart): number {
  const bucketSeconds = UNIT_MS[chart.unit] / 1000;
  switch (chart.format) {
    case 'duration':
      return bucketSeconds * 0.35;
    case 'bytes':
      return 64 * 1024 * 1024;
    case 'percent':
      return 35;
    case 'number':
      return 2;
    default:
      return 20;
  }
}

/** Масштаб серії зі знімка, щоб згенероване мало той самий порядок, що справжнє; знімок порожній — типовий. */
function baseOf(chart: UiChart, series: string | undefined): number {
  const values = chart.points.filter((p) => p.series === series && p.value > 0).map((p) => p.value);
  const fromSnapshot = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : defaultBase(chart);
  return chart.limit ? Math.min(fromSnapshot, chart.limit * 0.6) : fromSnapshot;
}

function round(chart: UiChart, value: number): number {
  if (chart.format === 'percent') return Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;
  if (chart.format === 'number') return Math.round(value * 100) / 100;
  return Math.max(0, Math.round(value));
}

export function generateChartPoints(chart: UiChart, id: string, now: number): UiChartPoint[] {
  const unitMs = UNIT_MS[chart.unit];
  const buckets = new Set(chart.points.map((p) => p.start)).size || DEFAULT_BUCKETS[chart.unit];
  const fromTones = chart.tones ? Object.keys(chart.tones) : [];
  const fromPoints = [...new Set(chart.points.map((p) => p.series))];
  const series: (string | undefined)[] = fromTones.length > 0 ? fromTones : fromPoints.length > 0 ? fromPoints : [undefined];
  const current = Math.floor(now / unitMs);
  const progress = (now - current * unitMs) / unitMs;
  const tick = Math.floor(now / TICK_MS);
  const cumulative = CUMULATIVE.has(chart.format);

  const points: UiChartPoint[] = [];
  for (const s of series) {
    const seed = `${id}:${s ?? ''}`;
    const base = baseOf(chart, s);
    // Друга серія stacked-графіка (помилки, 5xx…) — помітно менша за першу.
    const share = series.length > 1 && s !== series[0] ? 0.25 + 0.3 * hash01(seed) : 1;
    for (let i = current - buckets + 1; i <= current; i++) {
      let value = base * share * (0.35 + 1.3 * smooth(seed, i));
      if (i === current) value = cumulative ? value * Math.max(0.04, progress) : value * (0.85 + 0.3 * hash01(`${seed}:t${tick}`));
      points.push({ start: new Date(i * unitMs).toISOString(), value: round(chart, value), ...(s === undefined ? {} : { series: s }) });
    }
  }
  return points;
}

/** Сторінка з графіками, точки яких згенеровані на `now`; без графіків — та сама сторінка (`changed: false`). */
export function fillMockCharts(layout: UiPageLayout, now: number): { layout: UiPageLayout; changed: boolean } {
  let nodes: Record<string, UiNodeRow> | null = null;
  for (const row of Object.values(layout.nodes)) {
    if (row.node.type !== 'chart') continue;
    const chart = row.node as UiChart;
    nodes ??= { ...layout.nodes };
    nodes[row.id] = { ...row, node: { ...chart, points: generateChartPoints(chart, chart.id ?? row.id, now) } };
  }
  return nodes ? { layout: { ...layout, nodes }, changed: true } : { layout, changed: false };
}
