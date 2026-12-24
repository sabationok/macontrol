// TODO(cleanup): move to umbra-ui (Chart `mirror`) with the next lib batch, then delete this file and MirrorChart.tsx.

/** Точка графіка (як `ChartPoint` у бібліотеці). */
export interface MirrorPoint {
  start: string;
  value: number;
  series?: string;
  mark?: boolean;
}

/** Висота малюнка в одиницях viewBox і запас по краях кожної половини. */
export const MIRROR_HEIGHT = 100;
/** Висота половини, що лишається під стовпчики (решта — запас зверху й знизу). */
const HALF = 46;

export interface MirrorBar {
  index: number;
  start: string;
  series: string;
  side: 'up' | 'down';
  y: number;
  height: number;
}

export interface MirrorGeometry {
  starts: string[];
  /** Нульова лінія посередині. */
  zeroY: number;
  upMax: number;
  downMax: number;
  bars: MirrorBar[];
  /** Сума бакета за боком: вгору й вниз окремо. */
  totals: { up: number; down: number }[];
  /** Висота верхньої осі для лінії (ліміт, середнє): від нульової вгору, шкала верхньої половини. */
  upY: (value: number) => number;
}

/**
 * Геометрія двостороннього графіка: серії з `below` ідуть вниз від нульової лінії, решта вгору; кожна половина має
 * свою шкалу (максимум свого боку). Стовпчики одного боку в одному бакеті складаються стопкою від нуля.
 * `limit` і `average` — лише для верхньої половини.
 */
export function mirrorGeometry(
  points: readonly MirrorPoint[],
  below: readonly string[],
  opts: { limit?: number; average?: number } = {},
): MirrorGeometry {
  const starts = [...new Set(points.map((p) => p.start))].sort();
  const series = [...new Set(points.map((p) => p.series ?? ''))];
  const sideOf = (name: string): 'up' | 'down' => (below.includes(name) ? 'down' : 'up');
  const totals = starts.map((start) => {
    const t = { up: 0, down: 0 };
    for (const p of points) if (p.start === start) t[sideOf(p.series ?? '')] += p.value;
    return t;
  });
  const upMax = Math.max(1, opts.limit ?? 0, opts.average ?? 0, ...totals.map((t) => t.up));
  const downMax = Math.max(1, ...totals.map((t) => t.down));
  const zeroY = MIRROR_HEIGHT / 2;
  const bars: MirrorBar[] = [];
  starts.forEach((start, index) => {
    const used = { up: 0, down: 0 };
    for (const name of series) {
      const value = points.find((p) => p.start === start && (p.series ?? '') === name)?.value ?? 0;
      if (value <= 0) continue;
      const side = sideOf(name);
      const height = (value / (side === 'up' ? upMax : downMax)) * HALF;
      const offset = (used[side] / (side === 'up' ? upMax : downMax)) * HALF;
      used[side] += value;
      bars.push({ index, start, series: name, side, height, y: side === 'up' ? zeroY - offset - height : zeroY + offset });
    }
  });
  return { starts, zeroY, upMax, downMax, bars, totals, upY: (value) => zeroY - (value / upMax) * HALF };
}
