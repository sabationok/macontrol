'use client';
import { useEffect, useState } from 'react';

/** Годинник, що тікає раз на секунду, поки `active`; для відліку «діє ще». */
export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

export function remaining(until: string | null | undefined, now: number): string | null {
  if (!until) return null;
  const s = Math.floor((new Date(until).getTime() - now) / 1000);
  if (s <= 0) return null;
  return clockSpan(s);
}

/** «H:MM:SS» для кількості секунд. */
export function clockSpan(s: number): string {
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

