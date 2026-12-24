'use client';
// TODO(cleanup): move to umbra-ui (Chart / ChartBlock `mirror`) with the next lib batch, then import them from
// '@sabationok/umbra-ui' and delete this file and chart-mirror.ts.
import { BlockLayout, RollingText, Segmented, toneVar } from '@sabationok/umbra-ui';
import { useState, type ReactNode } from 'react';
import { MIRROR_HEIGHT, mirrorGeometry, type MirrorPoint } from './chart-mirror.ts';

export interface MirrorView {
  id: string;
  label?: string;
  points: MirrorPoint[];
  average?: { value: number; label: string };
  metrics?: { label: string; value: string }[];
  insights?: { id: string; title: string; text?: string; color?: string }[];
  empty?: ReactNode;
}

const WIDTH = 100;
const FALLBACK = ['accent', 'indigo', 'green', 'yellow', 'red'] as const;

function MirrorChart({ points, below, colors, color, limit, average, formatBucket, active, onActiveChange, empty, label }: {
  points: MirrorPoint[];
  below: string[];
  colors?: Record<string, string>;
  color: string;
  limit?: number;
  average?: { value: number; label: string };
  formatBucket: (start: string) => string;
  active: number | null;
  onActiveChange: (active: number | null) => void;
  empty?: ReactNode;
  label?: string;
}) {
  const geo = mirrorGeometry(points, below, { limit, average: average?.value });
  if (geo.starts.length === 0) return <>{empty ?? null}</>;
  const names = [...new Set(points.map((p) => p.series ?? ''))];
  const paint = (name: string, i: number) => colors?.[name] ?? (name ? toneVar(FALLBACK[i % FALLBACK.length]) : color);
  const slot = WIDTH / geo.starts.length;
  const barW = Math.max(0.6, slot * 0.62);
  return (
    <div className="u-chart">
      <svg viewBox={`0 0 ${WIDTH} ${MIRROR_HEIGHT}`} preserveAspectRatio="none" role="img" aria-label={label} onPointerLeave={() => onActiveChange(null)}>
        {[0.25, 0.75].map((f) => (
          <line key={f} x1="0" x2={WIDTH} y1={MIRROR_HEIGHT * f} y2={MIRROR_HEIGHT * f} stroke="var(--line)" strokeWidth="0.4" vectorEffect="non-scaling-stroke" />
        ))}
        {geo.starts.map((start, i) => (
          <g key={start} className="u-chart-col" onPointerEnter={() => onActiveChange(i)} data-dim={active !== null && active !== i ? 'true' : undefined} style={{ ['--i' as string]: i }}>
            <rect x={i * slot} y="0" width={slot} height={MIRROR_HEIGHT} fill="transparent" />
            {geo.bars.filter((b) => b.index === i).map((b) => (
              <rect
                key={b.series}
                className="u-chart-bar"
                data-side={b.side}
                x={i * slot + (slot - barW) / 2}
                y={b.y}
                width={barW}
                height={b.height}
                rx="0.6"
                fill={paint(b.series, names.indexOf(b.series))}
                style={{ y: b.y, height: b.height, transformOrigin: b.side === 'up' ? 'bottom' : 'top' }}
              />
            ))}
          </g>
        ))}
        <line x1="0" x2={WIDTH} y1={geo.zeroY} y2={geo.zeroY} stroke="var(--line-strong)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        {average ? <line x1="0" x2={WIDTH} y1={geo.upY(average.value)} y2={geo.upY(average.value)} stroke="var(--fg-3)" strokeWidth="1" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" /> : null}
        {limit ? <line x1="0" x2={WIDTH} y1={geo.upY(limit)} y2={geo.upY(limit)} stroke="var(--danger)" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" /> : null}
      </svg>
      <div className="u-chart-axis">
        <span>{formatBucket(geo.starts[0])}</span>
        {average ? <span className="u-chart-avg">┄ {average.label}</span> : null}
        <span>{formatBucket(geo.starts[geo.starts.length - 1])}</span>
      </div>
      {names.length > 1 ? (
        <div className="u-legend">
          {names.map((name, i) => (
            <span key={name}>
              <span className="u-dot" style={{ background: paint(name, i) }} />
              {name}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * `ChartBlock` бібліотеки з двосторонньою половиною: заголовок з вибором періоду, вгорі серії, внизу серії з `below`.
 * Підказка на ховері бакета показує обидва боки («Прийнято … · Віддано …»).
 */
export function MirrorChartBlock({ title, views, view, below, color, colors, limit, formatValue, formatBucket }: {
  title: string;
  views: MirrorView[];
  view?: string;
  below: string[];
  color?: string;
  colors?: Record<string, string>;
  limit?: number;
  formatValue: (value: number) => string;
  formatBucket: (start: string, view: MirrorView) => string;
}) {
  const [picked, setPicked] = useState(view ?? views[0]?.id ?? '');
  const [hover, setHover] = useState<number | null>(null);
  const current = views.find((v) => v.id === picked) ?? views[0];
  if (!current) return <BlockLayout start={<b className="u-chart-title">{title}</b>}>{null}</BlockLayout>;
  const geo = mirrorGeometry(current.points, below);
  const shown = hover ?? geo.starts.length - 1;
  const names = [...new Set(current.points.map((p) => p.series ?? ''))].filter(Boolean);
  const valueOf = (name: string) => current.points.filter((p) => p.start === geo.starts[shown] && (p.series ?? '') === name).reduce((s, p) => s + p.value, 0);
  const sides = [...names.filter((n) => !below.includes(n)), ...names.filter((n) => below.includes(n))];
  const detail = geo.starts[shown] ? `${formatBucket(geo.starts[shown], current)} · ${sides.map((n) => `${n} ${formatValue(valueOf(n))}`).join(' · ')}` : '';
  const multi = views.length > 1;
  return (
    <BlockLayout
      start={<b className="u-chart-title">{title}</b>}
      end={
        multi ? (
          <Segmented size="xs" value={current.id} options={views.map((v) => ({ value: v.id, label: v.label ?? v.id }))} onChange={(id) => { setPicked(id); setHover(null); }} />
        ) : (
          <RollingText className="u-chart-roll" value={detail} />
        )
      }
    >
      {multi && detail ? <small className="u-chart-pick tnum">{detail}</small> : null}
      <MirrorChart
        points={current.points}
        below={below}
        color={color ?? toneVar('accent')}
        colors={colors}
        limit={limit}
        average={current.average}
        formatBucket={(start) => formatBucket(start, current)}
        active={hover}
        onActiveChange={setHover}
        empty={current.empty}
        label={title}
      />
      {current.metrics?.length ? (
        <div className="u-chart-metrics">
          {current.metrics.map((m) => (
            <div key={m.label}><small>{m.label}</small><b className="tnum">{m.value}</b></div>
          ))}
        </div>
      ) : null}
      {current.insights?.length ? (
        <div className="u-chart-insights">
          {current.insights.map((i) => (
            <div key={i.id} style={{ ['--tone' as string]: i.color ?? 'var(--danger)' }}>
              <span className="u-dot" />
              <b>{i.title}</b>
              {i.text ? <span>{i.text}</span> : null}
            </div>
          ))}
        </div>
      ) : null}
    </BlockLayout>
  );
}
