// TEMP umbra-ui shim — target: Chart (columns keyed by position, tap to select).
// TODO(cleanup): move to umbra-ui with the next lib batch, then import Chart from '@sabationok/umbra-ui' and delete this file.
'use client';
import { toneVar, type ChartPoint } from '@sabationok/umbra-ui';
import { useState, type ReactNode } from 'react';

export interface ChartProps {
  points: ChartPoint[];
  colors?: Record<string, string>;
  color?: string;
  limit?: number;
  average?: { value: number; label: string };
  formatBucket: (start: string) => string;
  /** Hovered column. Controlled with `onActiveChange`; without them the chart keeps its own. */
  active?: number | null;
  onActiveChange?: (active: number | null) => void;
  /** Tapped column: stays lit until tapped again. */
  selected?: number | null;
  onSelect?: (index: number) => void;
  empty?: ReactNode;
  label?: string;
}

const FALLBACK_COLORS = [toneVar('accent'), toneVar('indigo'), toneVar('green'), toneVar('yellow'), toneVar('red')];
const W = 100;
const H = 100;

/**
 * Bare stacked bar chart. Columns are keyed by their position, not by the bucket: when the data changes (another
 * period, another measure) the same bars stay and move to the new heights instead of the chart being drawn anew.
 * A tap on a column selects it (`onSelect`); the frame around draws what the selection shows.
 */
export function Chart({ points, colors, color = toneVar('accent'), limit, average, formatBucket, active, onActiveChange, selected, onSelect, empty, label }: ChartProps) {
  const [ownActive, setOwnActive] = useState<number | null>(null);
  const hover = active === undefined ? ownActive : active;
  const lit = selected ?? hover;
  const setHover = (next: number | null) => {
    if (active === undefined) setOwnActive(next);
    onActiveChange?.(next);
  };

  const starts = [...new Set(points.map((p) => p.start))].sort();
  if (starts.length === 0) return <>{empty ?? null}</>;

  const series = [...new Set(points.map((p) => p.series ?? ''))];
  const colorOf = (s: string, i: number) => colors?.[s] ?? (s ? FALLBACK_COLORS[i % FALLBACK_COLORS.length] : color);
  const totals = starts.map((start) => points.filter((p) => p.start === start).reduce((sum, p) => sum + p.value, 0));
  const marked = starts.map((start) => points.some((p) => p.start === start && p.mark));
  const max = Math.max(1, limit ?? 0, average?.value ?? 0, ...totals);
  const yOf = (value: number) => H - (value / max) * (H - 8);
  const slot = W / starts.length;
  const bar = Math.max(0.6, slot * 0.62);

  return (
    <div className="u-chart">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={label} onPointerLeave={() => setHover(null)}>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="var(--line)" strokeWidth="0.4" vectorEffect="non-scaling-stroke" />
        ))}
        {starts.map((start, i) => {
          let y = H;
          return (
            <g
              key={i}
              className="u-chart-col"
              onPointerEnter={() => setHover(i)}
              onClick={onSelect ? () => onSelect(i) : undefined}
              data-dim={lit !== null && lit !== i ? 'true' : undefined}
              data-selected={selected === i ? 'true' : undefined}
              style={{ ['--i' as string]: i }}
            >
              <rect x={i * slot} y="0" width={slot} height={H} fill="transparent" />
              {series.map((s, si) => {
                const value = points.find((p) => p.start === start && (p.series ?? '') === s)?.value ?? 0;
                const h = (value / max) * (H - 8);
                y -= h;
                const fill = marked[i] && series.length === 1 ? 'var(--danger)' : colorOf(s, si);
                // Always drawn (a zero bar has no height), so a bar that comes back grows from the axis.
                return <rect key={s} className="u-chart-bar" x={i * slot + (slot - bar) / 2} y={y} width={bar} height={h} rx="0.6" fill={fill} style={{ y, height: h }} />;
              })}
            </g>
          );
        })}
        {average ? (
          <line x1="0" x2={W} y1={yOf(average.value)} y2={yOf(average.value)} stroke="var(--fg-3)" strokeWidth="1" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
        ) : null}
        {limit ? (
          <line x1="0" x2={W} y1={yOf(limit)} y2={yOf(limit)} stroke="var(--danger)" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        ) : null}
      </svg>
      <div className="u-chart-axis">
        <span>{formatBucket(starts[0])}</span>
        {average ? <span className="u-chart-avg">┄ {average.label}</span> : null}
        <span>{formatBucket(starts[starts.length - 1])}</span>
      </div>
      {series.length > 1 ? (
        <div className="u-legend">
          {series.map((s, i) => (
            <span key={s}>
              <span className="u-dot" style={{ background: colorOf(s, i) }} />
              {s}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
