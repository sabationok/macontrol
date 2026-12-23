// TEMP umbra-ui shim — target: ChartBlock (measures, one mounted chart, tap details).
// TODO(cleanup): move to umbra-ui with the next lib batch, then import ChartBlock from '@sabationok/umbra-ui' and delete
// this file.
'use client';
import { BlockLayout, ButtonGroup, RollingText, Segmented, type ChartView } from '@sabationok/umbra-ui';
import { useState, type CSSProperties } from 'react';
import { Chart } from './Chart';
import { Metrics } from './Metrics';

/** One measure of the chart (memory, CPU): its own views (periods) over the same time buckets as the others. */
export interface ChartMeasure {
  id: string;
  label: string;
  views: ChartView[];
  color: string;
  formatValue: (value: number) => string;
}

export interface ChartBlockProps {
  title: string;
  /** One measure: a plain chart with a period switch. Two or more: a measure switch above it. */
  measures: ChartMeasure[];
  measure?: string;
  /** Id of the view (period) shown first. */
  view?: string;
  colors?: Record<string, string>;
  limit?: number;
  formatBucket: (start: string, view: ChartView) => string;
}

const totalsOf = (view: ChartView) => {
  const starts = [...new Set(view.points.map((p) => p.start))].sort();
  return { starts, totals: starts.map((start) => view.points.filter((p) => p.start === start).reduce((sum, p) => sum + p.value, 0)) };
};

/**
 * A chart block with measures and periods. Switching either changes the data of the one chart that stays mounted:
 * bars move to their new heights, the picked value and the metrics roll to the new numbers, the block keeps its
 * height. A tap on a column pins a small card above it: the bucket, its value, the difference from the average and the
 * other measures' values for the same bucket.
 */
export function ChartBlock({ title, measures, measure, view, colors, limit, formatBucket }: ChartBlockProps) {
  const [measureId, setMeasureId] = useState(measure ?? measures[0]?.id ?? '');
  const current = measures.find((m) => m.id === measureId) ?? measures[0];
  const [viewId, setViewId] = useState(view ?? current?.views[0]?.id ?? '');
  const [active, setActive] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const chart = current?.views.find((v) => v.id === viewId) ?? current?.views[0];
  if (!current || !chart) return <BlockLayout start={<b className="u-chart-title">{title}</b>}>{null}</BlockLayout>;

  const { starts, totals } = totalsOf(chart);
  const shown = selected ?? active ?? starts.length - 1;
  const total = totals.reduce((a, b) => a + b, 0);
  const picked = starts[shown] ? `${formatBucket(starts[shown], chart)} · ${current.formatValue(totals[shown] ?? 0)}` : current.formatValue(total);
  const periods = current.views.length > 1;
  const reset = () => { setActive(null); setSelected(null); };
  const tip = selected !== null && starts[selected] ? (
    <ChartTip
      index={selected}
      count={starts.length}
      range={`${formatBucket(starts[selected], chart)}${starts[selected + 1] ? `–${formatBucket(starts[selected + 1], chart)}` : ''}`}
      value={current.formatValue(totals[selected] ?? 0)}
      delta={chart.average ? deltaText(totals[selected] - chart.average.value, current.formatValue) : undefined}
      others={measures.filter((m) => m.id !== current.id).flatMap((m) => {
        const other = m.views.find((v) => v.id === chart.id);
        if (!other) return [];
        const { starts: oStarts, totals: oTotals } = totalsOf(other);
        const at = oStarts.indexOf(starts[selected]);
        return at < 0 ? [] : [{ label: m.label, value: m.formatValue(oTotals[at] ?? 0) }];
      })}
      onClose={() => setSelected(null)}
    />
  ) : null;

  return (
    <BlockLayout
      start={<b className="u-chart-title">{title}</b>}
      end={
        periods ? (
          <ButtonGroup size="sm" value={chart.id} options={current.views.map((v) => ({ value: v.id, label: v.label ?? v.id }))} onChange={(id) => { setViewId(id); reset(); }} />
        ) : (
          <RollingText className="u-chart-roll" value={picked} />
        )
      }
    >
      {measures.length > 1 ? (
        <Segmented size="sm" value={current.id} options={measures.map((m) => ({ value: m.id, label: m.label }))} onChange={(id) => { setMeasureId(id); setSelected(null); }} />
      ) : null}
      {periods && starts[shown] ? <RollingText className="u-chart-pick tnum" value={picked} /> : null}
      <div className="u-chart-frame">
        <Chart
          points={chart.points}
          color={current.color}
          colors={colors}
          limit={limit}
          average={chart.average}
          formatBucket={(start) => formatBucket(start, chart)}
          active={active}
          onActiveChange={setActive}
          selected={selected}
          onSelect={(i) => setSelected((prev) => (prev === i ? null : i))}
          empty={chart.empty}
          label={title}
        />
        {tip}
      </div>
      {chart.metrics?.length ? <Metrics items={chart.metrics} /> : null}
      {chart.insights?.length ? (
        <div className="u-chart-insights">
          {chart.insights.map((insight) => (
            <div key={insight.id} style={{ '--tone': insight.color ?? 'var(--danger)' } as CSSProperties}>
              <span className="u-dot" />
              <b>{insight.title}</b>
              {insight.text ? <span>{insight.text}</span> : null}
            </div>
          ))}
        </div>
      ) : null}
    </BlockLayout>
  );
}

function deltaText(diff: number, format: (value: number) => string): string {
  if (Math.abs(diff) < 1e-9) return 'як середнє';
  return `на ${format(Math.abs(diff))} ${diff > 0 ? 'вище' : 'нижче'} середнього`;
}

/** The card over a tapped column: placed above it, kept inside the frame. */
function ChartTip({ index, count, range, value, delta, others, onClose }: {
  index: number;
  count: number;
  range: string;
  value: string;
  delta?: string;
  others: { label: string; value: string }[];
  onClose: () => void;
}) {
  const x = ((index + 0.5) / count) * 100;
  return (
    <div className="u-chart-tip" role="status" style={{ '--x': `${x}%` } as CSSProperties} onClick={onClose}>
      <b className="tnum">{range} · {value}</b>
      {delta ? <span>{delta}</span> : null}
      {others.map((o) => (
        <span key={o.label} className="tnum">{o.label}: {o.value}</span>
      ))}
    </div>
  );
}
