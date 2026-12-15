const relative = new Intl.RelativeTimeFormat('uk', { numeric: 'auto', style: 'short' });

export function formatLastSeen(iso: string | null, now: number): string {
  if (!iso) return 'ще не заходив';
  const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
  if (minutes === 0) return 'щойно';
  if (minutes < 60) return relative.format(-minutes, 'minute');
  if (minutes < 1440) return relative.format(-Math.floor(minutes / 60), 'hour');
  return relative.format(-Math.floor(minutes / 1440), 'day');
}
