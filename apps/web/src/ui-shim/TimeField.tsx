// TEMP umbra shim — target: @sabationok/umbra-ui TimeField
'use client';
import { Clock } from 'lucide-react';
import { Button } from '@sabationok/umbra-ui';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { formatTime, parseTime, timeCaption } from './time-caption';

type Segment = 'hour' | 'minute';

const ITEM = 32;
const POP_WIDTH = 248;
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const two = (n: number) => String(n).padStart(2, '0');

/**
 * Time of day `HH:MM`: a trigger with the value and a popover with an hour wheel, a minute wheel, a caption with the
 * time left to the next such moment and a confirm button. Pure: it knows no store or paths, `onConfirm` gets the text.
 * Keys: digits type into the active segment (two digits move on to minutes), ↑ / ↓ step it, ← / → / Tab switch the
 * segment, Enter confirms, Esc closes without a change.
 */
export function TimeField({ value, disabled, hint, confirmLabel = 'Почати', title = 'До', size = 'sm', onConfirm }: {
  /** `HH:MM`; none shows a placeholder. */
  value?: string;
  disabled?: boolean;
  /** Why the field is disabled; a tooltip and a small text beside it. */
  hint?: string;
  confirmLabel?: string;
  title?: string;
  size?: 'sm' | 'md';
  onConfirm: (value: string) => void;
}) {
  const parsed = parseTime(value);
  const trigger = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [hour, setHour] = useState(0);
  const [minute, setMinute] = useState(0);
  const [segment, setSegment] = useState<Segment>('hour');
  const [at, setAt] = useState<{ left: number; top: number }>({ left: 0, top: 0 });
  const typed = useRef('');

  const show = () => {
    const base = parsed ?? { hour: new Date().getHours(), minute: new Date().getMinutes() };
    setHour(base.hour);
    setMinute(base.minute);
    setSegment('hour');
    typed.current = '';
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

  const pick = (next: Segment) => {
    typed.current = '';
    setSegment(next);
  };
  const step = (delta: number) => {
    typed.current = '';
    if (segment === 'hour') setHour((h) => (h + delta + 24) % 24);
    else setMinute((m) => (m + delta + 60) % 60);
  };
  const typeDigit = (digit: number) => {
    const first = typed.current === '';
    if (segment === 'hour') {
      const next = first ? digit : Math.min(23, Number(typed.current) * 10 + digit);
      setHour(next);
      if (!first || digit > 2) return pick('minute');
      typed.current = String(digit);
      return;
    }
    const next = first ? digit : Math.min(59, Number(typed.current) * 10 + digit);
    setMinute(next);
    typed.current = first && digit <= 5 ? String(digit) : '';
  };

  const onKeyDown = (event: ReactKeyboardEvent) => {
    const key = event.key;
    if (key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      return close();
    }
    if (key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      return confirm();
    }
    if (/^\d$/.test(key)) {
      event.preventDefault();
      return typeDigit(Number(key));
    }
    if (key === 'ArrowUp' || key === 'ArrowDown') {
      event.preventDefault();
      return step(key === 'ArrowUp' ? -1 : 1);
    }
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      event.preventDefault();
      return pick(key === 'ArrowLeft' ? 'hour' : 'minute');
    }
    if (key === 'Tab') {
      // Tab walks hour → minute → (the confirm button); Shift+Tab walks back.
      if (!event.shiftKey && segment === 'hour') {
        event.preventDefault();
        pick('minute');
      } else if (event.shiftKey && segment === 'minute') {
        event.preventDefault();
        pick('hour');
      }
    }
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
                <span className="u-time-big tnum">
                  <button type="button" tabIndex={-1} className="u-time-seg" data-active={segment === 'hour'} onClick={() => pick('hour')}>{two(hour)}</button>
                  :
                  <button type="button" tabIndex={-1} className="u-time-seg" data-active={segment === 'minute'} onClick={() => pick('minute')}>{two(minute)}</button>
                </span>
              </div>
              <div className="u-time-wheels">
                <Wheel label="Години" items={HOURS} selected={hour} onSelect={(n) => (typed.current = '', setHour(n), setSegment('hour'))} />
                <Wheel label="Хвилини" items={MINUTES} selected={minute} onSelect={(n) => (typed.current = '', setMinute(n), setSegment('minute'))} />
              </div>
              <div className="u-time-foot">
                <span className="u-time-caption">{timeCaption(hour, minute, new Date())}</span>
                <Button size="sm" variant="accent" onClick={confirm}>{confirmLabel}</Button>
              </div>
            </div>,
            document.body,
          )
        : null}
    </span>
  );
}

/** One scroll-snap wheel: the item at the centre is the selected one; a click on an item selects it. */
function Wheel({ label, items, selected, onSelect }: { label: string; items: number[]; selected: number; onSelect: (n: number) => void }) {
  const list = useRef<HTMLDivElement>(null);
  const settle = useRef<number | undefined>(undefined);
  // Keep the selected item centred; a scroll that already ends there changes nothing.
  useLayoutEffect(() => {
    const el = list.current;
    if (el && Math.round(el.scrollTop / ITEM) !== selected) el.scrollTop = selected * ITEM;
  }, [selected]);
  useEffect(() => () => window.clearTimeout(settle.current), []);
  return (
    <div
      ref={list}
      className="u-time-wheel"
      role="listbox"
      aria-label={label}
      onScroll={(event) => {
        const el = event.currentTarget;
        window.clearTimeout(settle.current);
        settle.current = window.setTimeout(() => {
          const index = Math.min(items.length - 1, Math.max(0, Math.round(el.scrollTop / ITEM)));
          if (index !== selected) onSelect(items[index]);
        }, 90);
      }}
    >
      {items.map((n) => (
        <button key={n} type="button" tabIndex={-1} role="option" aria-selected={n === selected} className="u-time-item tnum" data-selected={n === selected} onClick={() => onSelect(n)}>
          {two(n)}
        </button>
      ))}
    </div>
  );
}
