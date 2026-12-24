// TEMP umbra shim — target: @sabationok/umbra-ui TimeField
/** Pure key handling of the TimeField popover: digits, steps, segment switch, confirm / close. */

export type TimeSegment = 'hour' | 'minute';

export interface TimeEntry {
  hour: number;
  minute: number;
  segment: TimeSegment;
  /** Digits typed into the active segment so far (`''` = none). */
  typed: string;
}

export type TimeKeyEffect = 'confirm' | 'close' | null;

export interface TimeKeyResult {
  entry: TimeEntry;
  effect: TimeKeyEffect;
  /** The key was handled: the caller prevents the default. */
  handled: boolean;
}

export function timeEntry(hour: number, minute: number): TimeEntry {
  return { hour, minute, segment: 'hour', typed: '' };
}

function typeDigit(entry: TimeEntry, digit: number): TimeEntry {
  const first = entry.typed === '';
  if (entry.segment === 'hour') {
    const hour = first ? digit : Math.min(23, Number(entry.typed) * 10 + digit);
    if (!first || digit > 2) return { ...entry, hour, segment: 'minute', typed: '' };
    return { ...entry, hour, typed: String(digit) };
  }
  const minute = first ? digit : Math.min(59, Number(entry.typed) * 10 + digit);
  return { ...entry, minute, typed: first && digit <= 5 ? String(digit) : '' };
}

/** One key press: the new entry and what the popover must do (confirm / close). */
export function reduceTimeKey(entry: TimeEntry, key: string, shift = false): TimeKeyResult {
  const done = (next: TimeEntry, effect: TimeKeyEffect = null): TimeKeyResult => ({ entry: next, effect, handled: true });
  if (key === 'Escape') return done(entry, 'close');
  if (key === 'Enter') return done(entry, 'confirm');
  if (/^\d$/.test(key)) return done(typeDigit(entry, Number(key)));
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    const delta = key === 'ArrowUp' ? -1 : 1;
    return done(
      entry.segment === 'hour'
        ? { ...entry, typed: '', hour: (entry.hour + delta + 24) % 24 }
        : { ...entry, typed: '', minute: (entry.minute + delta + 60) % 60 },
    );
  }
  if (key === 'ArrowLeft' || key === 'ArrowRight') return done({ ...entry, typed: '', segment: key === 'ArrowLeft' ? 'hour' : 'minute' });
  if (key === 'Tab') {
    // Tab walks hour → minute → (the confirm button); Shift+Tab walks back.
    if (!shift && entry.segment === 'hour') return done({ ...entry, typed: '', segment: 'minute' });
    if (shift && entry.segment === 'minute') return done({ ...entry, typed: '', segment: 'hour' });
  }
  return { entry, effect: null, handled: false };
}
