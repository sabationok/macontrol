import type { TimeSegment } from './time-keys';

export function wheelValue(value: number, part: TimeSegment, steps: number) {
  const count = part === 'hour' ? 24 : 60;
  return (value + steps % count + count) % count;
}

// Pixel deltas accumulate across trackpad events. Line and page events already describe discrete motion.
export function wheelDelta(remainder: number, mode: number, delta: number) {
  if (mode !== 0) return { steps: Math.sign(delta), remainder: 0 };
  const threshold = 48;
  const total = (remainder * delta < 0 ? 0 : remainder) + delta;
  const steps = Math.trunc(total / threshold);
  if (Math.abs(steps) > 1) return { steps: Math.sign(steps), remainder: 0 };
  return { steps, remainder: total % threshold };
}
