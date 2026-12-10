// TODO(cleanup): move to umbra-ui (Donut) with the next lib batch, then import it from '@sabationok/umbra-ui' and delete this folder.
'use client';
import { ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toneVar } from '@sabationok/umbra-ui';
import type { UiTone } from '@macontrol/contracts';

export interface DonutSlice {
  id: string;
  label: string;
  value: number;
  valueLabel: string;
  tone?: UiTone;
  hint?: string;
  /** Рядок легенди й шматок клікабельні. */
  onOpen?: () => void;
}

export interface DonutProps {
  slices: DonutSlice[];
  /** Ціле; більше за суму шматків — решта кола порожня (`restLabel`). */
  total?: number;
  center?: string;
  caption?: string;
  restLabel?: string;
  restValueLabel?: string;
}

const R = 42;
const C = 2 * Math.PI * R;
/** Щілина між шматками, частка кола. */
const GAP = 0.006;

/** Кругова діаграма: кільце з шматками, великий підпис у центрі, легенда рядками під ним. */
export function Donut({ slices, total, center, caption, restLabel, restValueLabel }: DonutProps) {
  const [hover, setHover] = useState<string | null>(null);
  // Поява: перший кадр малює шматки нульовими з початку кола, далі CSS-перехід розкручує їх на місця.
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => setGrown(true)));
    return () => cancelAnimationFrame(frame);
  }, []);
  const sum = slices.reduce((acc, slice) => acc + Math.max(0, slice.value), 0);
  const whole = Math.max(total ?? sum, sum, 1);
  let offset = 0;
  const arcs = slices.map((slice) => {
    const part = Math.max(0, slice.value) / whole;
    const arc = { slice, start: offset, part };
    offset += part;
    return arc;
  });
  const rest = total !== undefined && total > sum && restLabel;
  return (
    <div className="u-donut">
      <div className="u-donut-ring">
        <svg viewBox="0 0 100 100" role="img" aria-label={center}>
          <circle cx="50" cy="50" r={R} className="u-donut-track" />
          {arcs.map(({ slice, start, part }) =>
            part > GAP ? (
              <circle
                key={slice.id}
                cx="50"
                cy="50"
                r={R}
                className="u-donut-arc"
                data-dim={hover !== null && hover !== slice.id ? 'true' : undefined}
                data-open={slice.onOpen ? 'true' : undefined}
                stroke={toneVar(slice.tone ?? 'gray')}
                strokeDasharray={`${grown ? (part - GAP) * C : 0} ${C}`}
                strokeDashoffset={grown ? -start * C : 0}
                onPointerEnter={() => setHover(slice.id)}
                onPointerLeave={() => setHover(null)}
                onClick={slice.onOpen}
              />
            ) : null,
          )}
        </svg>
        <div className="u-donut-center">
          <b className="tnum">{center}</b>
          {caption ? <small>{caption}</small> : null}
        </div>
      </div>
      <div className="u-donut-legend">
        {slices.map((slice) => {
          const body = (
            <>
              <span className="u-dot" style={{ ['--tone' as string]: toneVar(slice.tone ?? 'gray') }} />
              <span className="u-donut-label">
                {slice.label}
                {slice.hint ? <small> · {slice.hint}</small> : null}
              </span>
              <span className="u-donut-value tnum">{slice.valueLabel}</span>
              {slice.onOpen ? <ChevronRight className="u-donut-chevron" /> : null}
            </>
          );
          const common = { 'data-dim': hover !== null && hover !== slice.id ? 'true' : undefined, onPointerEnter: () => setHover(slice.id), onPointerLeave: () => setHover(null) };
          return slice.onOpen ? (
            <button key={slice.id} type="button" className="u-donut-row" {...common} onClick={slice.onOpen}>
              {body}
            </button>
          ) : (
            <div key={slice.id} className="u-donut-row" {...common}>
              {body}
            </div>
          );
        })}
        {rest ? (
          <div className="u-donut-row" data-rest="true">
            <span className="u-dot" style={{ ['--tone' as string]: 'var(--line-strong)' }} />
            <span className="u-donut-label">{restLabel}</span>
            <span className="u-donut-value tnum">{restValueLabel}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
