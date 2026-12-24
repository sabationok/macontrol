// TEMP umbra-ui shim — target: Metrics (the `.u-chart-metrics` cells as their own component; ChartBlock uses it too).
// TODO(cleanup): move to umbra-ui with the next lib batch, then import it from '@sabationok/umbra-ui' and delete this file.
'use client';
import type { CSSProperties } from 'react';
import { RollingText, toneVar, type Tone } from '@sabationok/umbra-ui';

export interface MetricCell {
  label: string;
  value: string;
  /** Колір значення лише там, де є стан; без нього — звичайний текст. */
  tone?: Tone;
}

/**
 * Сітка метрик: клітинки рівної ширини на `--surface-2`, між ними тонка лінія, зверху дрібна сіра назва, під нею значення
 * (цифри рівної ширини, змінене значення прокручується). Та сама, що під графіком; на картці — замість значків.
 */
export function Metrics({ items, className }: { items: MetricCell[]; className?: string }) {
  if (items.length === 0) return null;
  return (
    <div className={className ? `u-chart-metrics ${className}` : 'u-chart-metrics'}>
      {items.map((m) => (
        <div key={m.label} style={m.tone ? ({ '--metric-tone': toneVar(m.tone) } as CSSProperties) : undefined} data-tone={m.tone ? 'true' : undefined}>
          <small>{m.label}</small>
          <b className="tnum">
            <RollingText value={m.value} />
          </b>
        </div>
      ))}
    </div>
  );
}
