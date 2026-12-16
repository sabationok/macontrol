// TEMP umbra shim — target: @sabationok/umbra-ui TimeField
/** Pure helpers of the TimeField caption: the only time math the client does («Сьогодні · 59 хв»). */

/** Parses `HH:MM` (24 h); anything else is null. */
export function parseTime(value: string | undefined): { hour: number; minute: number } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value ?? '');
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour <= 23 && minute <= 59 ? { hour, minute } : null;
}

export function formatTime(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** Minutes from the local clock to the next occurrence of `hour:minute`; a time that is not ahead rolls to tomorrow. */
export function minutesUntil(hour: number, minute: number, now: Date): { minutes: number; tomorrow: boolean } {
  const diff = hour * 60 + minute - (now.getHours() * 60 + now.getMinutes());
  return diff > 0 ? { minutes: diff, tomorrow: false } : { minutes: diff + 1440, tomorrow: true };
}

/** `59 хв`, `1 г`, `23 г 10 хв`. */
export function formatSpan(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} хв`;
  return m ? `${h} г ${m} хв` : `${h} г`;
}

/** «Сьогодні · 59 хв» / «Завтра · 23 г 10 хв». */
export function timeCaption(hour: number, minute: number, now: Date): string {
  const { minutes, tomorrow } = minutesUntil(hour, minute, now);
  return `${tomorrow ? 'Завтра' : 'Сьогодні'} · ${formatSpan(minutes)}`;
}

/** Caption of the saved value from the server's facts (day and minutes left); no client clock. */
export function savedCaption(day: 'today' | 'tomorrow' | null | undefined, minutes: number | null | undefined): string | undefined {
  if (!day || minutes == null) return undefined;
  return `${day === 'tomorrow' ? 'Завтра' : 'Сьогодні'} · ${formatSpan(minutes)}`;
}
