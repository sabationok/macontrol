import { formatHhmm } from '../../common/format-hhmm';

/** «Сьогодні 14:02», «Вчора 16:12», «05.12 10:00». */
export function dayTimeLabel(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const time = formatHhmm(iso) ?? '';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === now.toDateString()) return `Сьогодні ${time}`;
  if (date.toDateString() === yesterday.toDateString()) return `Вчора ${time}`;
  return `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')} ${time}`;
}
