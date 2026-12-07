import type { LiveValue, UiList, UiStatusBadge } from '@macontrol/contracts';
import { formatHhmm } from '../../common/format-hhmm';
import type { MemoryEventEntity } from '../entities/memory-event.entity';
import type { MemoryEventKind } from '../types/memory-event.types';
import type { MemoryView } from '../types/memory-view.types';
import type { AppTrend } from './app-trend';
import { dayTimeLabel } from './day-time-label';
import { formatGb, formatGbOf, toGb } from './format-gb';
import { PRESSURE_LABEL } from './pressure';
import { pluralUk } from './plural-uk';

const TREND_LABEL: Record<AppTrend, string> = { up: 'росте', down: 'меншає', flat: 'стабільно' };
const PROCESS_FORMS = ['процес', 'процеси', 'процесів'] as const;
/** Програма від стількох ГБ — червоний бейдж. */
const BIG_APP_GB = 8;
const KIND_LABEL: Record<Exclude<MemoryEventKind, 'pressure'>, string> = { bigApp: 'велика програма', swapFull: 'своп', closed: 'закрито' };

/**
 * `live.memory.*`: усе, що на сторінках «Памʼяті» міняється під час роботи — тиск, смужки, розміри програм, події.
 * Сторінки лише підписані на ці шляхи, тож новий замір не перебудовує їх.
 */
export function memoryLive(view: MemoryView): Record<string, LiveValue> {
  const { sample } = view;
  const apps: Record<string, { status: UiStatusBadge; comment: string }> = {};
  for (const app of sample?.top ?? []) {
    const trend = TREND_LABEL[view.trends[app.key] ?? 'flat'];
    const comment = app.self ? 'сервер і воркер' : app.processes > 1 ? `${app.processes} ${pluralUk(app.processes, PROCESS_FORMS)} разом · ${trend}` : trend;
    apps[app.key] = { status: { label: formatGb(app.bytes), tone: !app.self && toGb(app.bytes) >= BIG_APP_GB ? 'red' : 'gray' }, comment };
  }
  const pressure = sample?.pressure ?? 'normal';
  const swapGrowing = view.swapTrend === 'up';
  return {
    /** `normal` | `yellow` | `red` | `none` (заміру немає): за ним `show` плашки і рядка «немає даних». */
    pressure: sample ? pressure : 'none',
    noticeVariant: pressure === 'red' ? 'error' : 'warn',
    noticeIcon: pressure === 'red' ? { symbol: 'exclamationmark.octagon.fill', tone: 'red' } : { symbol: 'exclamationmark.triangle.fill', tone: 'yellow' },
    noticeTitle: `Тиск на памʼять: ${PRESSURE_LABEL[pressure]}`,
    noticeText: noticeText(view),
    usedValue: sample ? toGb(sample.usedBytes) : 0,
    usedMax: sample ? toGb(sample.totalBytes) : 1,
    usedLabel: sample ? formatGbOf(sample.usedBytes, sample.totalBytes) : '—',
    swapValue: sample ? toGb(sample.swapUsedBytes) : 0,
    swapMax: sample && sample.swapTotalBytes > 0 ? toGb(sample.swapTotalBytes) : 1,
    swapLabel: !sample ? '—' : sample.swapTotalBytes > 0 ? `${formatGbOf(sample.swapUsedBytes, sample.swapTotalBytes)}${swapGrowing ? ' · росте' : ''}` : 'не використовується',
    compressed: sample ? formatGb(sample.compressedBytes) : '—',
    apps,
    events: view.events.map(eventItem),
  };
}

function noticeText(view: MemoryView): string {
  const { sample } = view;
  if (!sample) return '';
  const parts: string[] = [];
  const top = sample.top.find((app) => !app.self);
  if (top) parts.push(`Найбільше їсть ${top.title}: ${formatGb(top.bytes)}.`);
  if (sample.swapTotalBytes > 0 && sample.swapUsedBytes / sample.swapTotalBytes >= 0.7) parts.push(view.swapTrend === 'up' ? 'Своп майже повний і росте.' : 'Своп майже повний.');
  if (view.warnedAt) parts.push(`Попередження надіслано о ${formatHhmm(view.warnedAt)}.`);
  return parts.join(' ');
}

/** «Сьогодні 14:02 · жовтий» · «Claude 21 ГБ» · «попередження надіслано». */
function eventItem(event: MemoryEventEntity): UiList['items'][number] {
  const label = event.kind === 'pressure' ? PRESSURE_LABEL[event.pressure] : KIND_LABEL[event.kind];
  return {
    id: String(event.id),
    label: `${dayTimeLabel(event.occurredAt)} · ${label}`,
    value: event.appTitle && event.appBytes !== null ? `${event.appTitle} ${Math.round(toGb(event.appBytes))} ГБ` : '—',
    hint: event.note ?? undefined,
  };
}
