// TEMP umbra shim — target: @sabationok/umbra-ui TimeField
'use client';
import { Clock } from 'lucide-react';
import { Button } from '@sabationok/umbra-ui';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Modal } from './Modal';
import { formatTime, parseTime, timeCaption } from './time-caption';
import { reduceTimeKey, timeEntry, type TimeEntry, type TimeSegment } from './time-keys';
import { wheelDelta, wheelValue } from './time-wheel';

const POP_WIDTH = 248;
const two = (n: number) => String(n).padStart(2, '0');

/**
 * Time of day `HH:MM`: a trigger with the value and a popover with an hour wheel, a minute wheel, a caption with the
 * time left to the next such moment and a confirm button. Pure: it knows no store or paths, `onConfirm` gets the text.
 * Keys: digits type into the active segment (two digits move on to minutes), ↑ / ↓ step it, ← / → / Tab switch the
 * segment, Enter confirms, Esc closes without a change.
 */
export function TimeField({ value, disabled, hint, confirmLabel = 'Почати', title = 'До', size = 'sm', caption, onConfirm }: {
  /** `HH:MM`; none shows a placeholder. */
  value?: string;
  disabled?: boolean;
  /** Why the field is disabled; a tooltip and a small text beside it. */
  hint?: string;
  confirmLabel?: string;
  title?: string;
  size?: 'sm' | 'md';
  /** Caption of the saved value, built by the server; shown while the wheels still point at `value`. */
  caption?: string;
  onConfirm: (value: string) => void;
}) {
  const parsed = parseTime(value);
  const trigger = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [entry, setEntry] = useState<TimeEntry>(() => timeEntry(0, 0));
  const { hour, minute, segment } = entry;
  const [at, setAt] = useState<{ left: number; top: number }>({ left: 0, top: 0 });

  const show = () => {
    const base = parsed ?? { hour: new Date().getHours(), minute: new Date().getMinutes() };
    setEntry(timeEntry(base.hour, base.minute));
    setOpen(true);
  };
  const close = useCallback(() => {
    setOpen(false);
    trigger.current?.focus();
  }, []);
  const confirm = () => {
    onConfirm(formatTime(hour, minute));
    setOpen(false);
  };

  // Place the popover under the trigger (above when there is no room), inside the viewport.
  useLayoutEffect(() => {
    if (!open || !trigger.current) return;
    const rect = trigger.current.getBoundingClientRect();
    const height = pop.current?.offsetHeight ?? 300;
    const left = Math.min(Math.max(8, rect.right - POP_WIDTH), window.innerWidth - POP_WIDTH - 8);
    const below = rect.bottom + 6;
    const top = below + height > window.innerHeight - 8 ? Math.max(8, rect.top - height - 6) : below;
    setAt({ left, top });
    pop.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!pop.current?.contains(target) && !trigger.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('resize', close);
    };
  }, [open, close]);

  const pick = (next: 'hour' | 'minute') => setEntry((e) => ({ ...e, typed: '', segment: next }));

  const turn = useCallback((part: TimeSegment, steps: number) => {
    setEntry((e) => ({ ...e, segment: part, typed: '', [part]: wheelValue(e[part], part, steps) }));
  }, []);

  const onKeyDown = (event: ReactKeyboardEvent) => {
    const result = reduceTimeKey(entry, event.key, event.shiftKey);
    if (!result.handled) return;
    event.preventDefault();
    if (result.effect) event.stopPropagation();
    setEntry(result.entry);
    if (result.effect === 'close') close();
    else if (result.effect === 'confirm') onConfirm(formatTime(result.entry.hour, result.entry.minute)), setOpen(false);
  };

  return (
    <span className="u-time" data-size={size}>
      <button
        ref={trigger}
        type="button"
        className="u-time-trigger"
        data-empty={parsed ? undefined : 'true'}
        disabled={disabled}
        title={disabled ? hint : undefined}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => (open ? close() : show())}
      >
        <span className="u-time-value tnum">{parsed ? formatTime(parsed.hour, parsed.minute) : '--:--'}</span>
        <Clock size={14} aria-hidden="true" />
      </button>
      {disabled && hint ? <small className="u-time-hint">{hint}</small> : null}
      {open
        ? createPortal(
            <div ref={pop} className="u-time-pop" role="dialog" aria-label={title} tabIndex={-1} style={{ left: at.left, top: at.top }} onKeyDown={onKeyDown}>
              <div className="u-time-head">
                <span className="u-time-title">{title}</span>
                <span className="u-time-pill tnum">
                  <button type="button" tabIndex={-1} className="u-time-seg" data-active={segment === 'hour'} onClick={() => pick('hour')}>{two(hour)}</button>
                  :
                  <button type="button" tabIndex={-1} className="u-time-seg" data-active={segment === 'minute'} onClick={() => pick('minute')}>{two(minute)}</button>
                </span>
              </div>
              <div className="u-time-wheels">
                <Wheel label="Години" part="hour" selected={hour} onTurn={turn} />
                <span className="u-time-colon" aria-hidden="true">:</span>
                <Wheel label="Хвилини" part="minute" selected={minute} onTurn={turn} />
              </div>
              <div className="u-time-foot">
                <span className="u-time-caption">{caption && parsed && parsed.hour === hour && parsed.minute === minute ? caption : timeCaption(hour, minute, new Date())}</span>
                <Button size="sm" variant="accent" onClick={confirm}>{confirmLabel}</Button>
              </div>
            </div>,
            document.body,
          )
        : null}
    </span>
  );
}

/**
 * A duration in minutes picked with the same drums in a modal: hours and minutes (by `step`). The confirm button is
 * off while the value is outside `min`…`max`.
 */
export function DurationWheelModal({ title, value, min, max, step, confirmLabel = 'Зберегти', format, onConfirm, onClose }: {
  title: string;
  /** Minutes the drums open on. */
  value: number;
  min: number;
  max: number;
  step: number;
  confirmLabel?: string;
  format: (minutes: number) => string;
  onConfirm: (minutes: number) => void;
  onClose: () => void;
}) {
  const [time, setTime] = useState(() => {
    const start = Math.min(max, Math.max(min, Math.round(value / step) * step));
    return { hour: Math.floor(start / 60), minute: start % 60 };
  });
  const hours = Math.floor(max / 60) + 1;
  const total = time.hour * 60 + time.minute;
  const fits = total >= min && total <= max;
  const turn = useCallback((part: TimeSegment, steps: number) => {
    setTime((t) => part === 'hour'
      ? { ...t, hour: wheelValue(t.hour, part, steps, hours) }
      : { ...t, minute: wheelValue(t.minute, part, steps * step) });
  }, [hours, step]);

  return (
    <Modal
      title={title}
      cancel="Скасувати"
      onClose={onClose}
      actions={<Button variant="accent" disabled={!fits} onClick={() => onConfirm(total)}>{confirmLabel}</Button>}
    >
      <div className="u-time-wheels">
        <Wheel label="Години" part="hour" selected={time.hour} count={hours} onTurn={turn} />
        <span className="u-time-colon" aria-hidden="true">:</span>
        <Wheel label="Хвилини" part="minute" selected={time.minute} step={step} onTurn={turn} />
      </div>
      <p className="u-time-total tnum">{fits ? format(total) : `Від ${format(min)} до ${format(max)}`}</p>
    </Modal>
  );
}

function Wheel({ label, part, selected, step = 1, count, onTurn }: {
  label: string;
  part: TimeSegment;
  selected: number;
  step?: number;
  count?: number;
  onTurn: (part: TimeSegment, steps: number) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const touchY = useRef(0);

  useEffect(() => {
    const el = list.current;
    if (!el) return;
    let remainder = 0;
    let last = 0;
    // React's delegated wheel listener is passive. Keep scrolling inside this drum.
    const scroll = (event: WheelEvent) => {
      if (event.ctrlKey) return;
      event.preventDefault();
      const delta = wheelDelta(event.timeStamp - last > 180 ? 0 : remainder, event.deltaMode, event.deltaY);
      last = event.timeStamp;
      remainder = delta.remainder;
      if (delta.steps) onTurn(part, delta.steps);
    };
    el.addEventListener('wheel', scroll, { passive: false });
    return () => el.removeEventListener('wheel', scroll);
  }, [part, onTurn]);

  return (
    <div
      ref={list}
      className="u-time-wheel"
      role="listbox"
      aria-label={label}
      onTouchStart={(event) => { touchY.current = event.touches[0].clientY; }}
      onTouchMove={(event) => {
        if (event.touches.length !== 1) return;
        const y = event.touches[0].clientY;
        const { steps, remainder } = wheelDelta(0, 0, touchY.current - y);
        if (steps) {
          touchY.current = y + remainder;
          onTurn(part, steps);
        }
      }}
    >
      {[-1, 0, 1].map((offset) => (
        <button key={offset} type="button" tabIndex={-1} role="option" aria-selected={offset === 0} className="u-time-item tnum" onClick={() => onTurn(part, offset)}>
          {two(wheelValue(selected, part, offset * step, count))}
        </button>
      ))}
    </div>
  );
}
