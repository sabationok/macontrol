import type { LiveValue, UiDonutSlice, UiList, UiStatusBadge, UiTone } from '@macontrol/contracts';
import { MEMORY_TOP_COUNT, memoryAppRoute, memoryGroupRoute } from '../constants/memory';
import { memoryGroupLive, memoryGroupOpenable } from './memory-group-live';
import { formatHhmm } from '../../common/format-hhmm';
import type { MemoryEventEntity } from '../entities/memory-event.entity';
import type { MemoryEventKind } from '../types/memory-event.types';
import type { MemoryApp } from '../types/memory-sample.types';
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
/** Кольори шматків кола по черзі; решта й «Інші» — сірі. */
const SLICE_TONES: UiTone[] = ['accent', 'indigo', 'green', 'yellow', 'orange'];
const OTHERS_TITLE = 'Інші';
const KIND_LABEL: Record<Exclude<MemoryEventKind, 'pressure'>, string> = { bigApp: 'велика програма', swapFull: 'своп', closed: 'закрито' };

/**
 * `live.memory.*`: усе, що на сторінках «Памʼяті» міняється під час роботи — тиск, смужки, розміри програм, події.
 * Сторінки лише підписані на ці шляхи, тож новий замір не перебудовує їх.
 */
export function memoryLive(view: MemoryView): Record<string, LiveValue> {
  const { sample } = view;
  const apps: Record<string, LiveValue> = {};
  const totalBytes = sample?.totalBytes ?? 0;
  for (const app of sample?.top ?? []) {
    const trend = TREND_LABEL[view.trends[app.key] ?? 'flat'];
    const comment = app.self ? 'сервер і воркер' : app.processes > 1 ? `${app.processes} ${pluralUk(app.processes, PROCESS_FORMS)} разом · ${trend}` : trend;
    apps[app.key] = { status: { label: formatGb(app.bytes), tone: !app.self && toGb(app.bytes) >= BIG_APP_GB ? 'red' : 'gray' }, comment, ...appDetail(app, totalBytes, Date.now()) };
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
    donut: topDonut(view),
    events: view.events.map(eventItem),
  };
}

/** Коло «Найбільше їдять»: програми зі списку, «Інші й система» до зайнятого, решта до всієї памʼяті — «Вільно». */
function topDonut(view: MemoryView): LiveValue {
  const { sample } = view;
  if (!sample) return { slices: [], total: 1, center: '—', caption: '', free: '—' };
  const shown = sample.top.slice(0, MEMORY_TOP_COUNT);
  const slices: UiDonutSlice[] = shown.map((app, index) => ({
    id: app.key,
    label: app.title,
    value: app.bytes,
    valueLabel: formatGb(app.bytes),
    tone: SLICE_TONES[index % SLICE_TONES.length],
    open: memoryAppRoute(app.key),
    hint: app.processes > 1 ? String(app.processes) : undefined,
  }));
  const rest = sample.usedBytes - shown.reduce((sum, app) => sum + app.bytes, 0);
  if (rest > 0) slices.push({ id: 'rest', label: 'Інші й система', value: rest, valueLabel: formatGb(rest), tone: 'gray' });
  return {
    slices: slices as unknown as LiveValue,
    total: sample.totalBytes,
    center: formatGb(sample.usedBytes),
    caption: `з ${formatGb(sample.totalBytes)}`,
    free: formatGb(Math.max(0, sample.totalBytes - sample.usedBytes)),
  };
}

/** Сторінка програми: разом, найбільший процес, групи списком і колом. */
function appDetail(app: MemoryApp, totalBytes: number, now: number): Record<string, LiveValue> {
  const opens = (group: MemoryApp['groups'][number]) => (memoryGroupOpenable(group) ? { open: memoryGroupRoute(app.key, group.key) } : {});
  const tone = (title: string, index: number): UiTone => (title === OTHERS_TITLE ? 'gray' : SLICE_TONES[index % SLICE_TONES.length]);
  const largest = app.groups.flatMap((group) => (group.largest ? [{ ...group.largest, group: group.title }] : [])).sort((a, b) => b.bytes - a.bytes)[0];
  const groupHint = (title: string) => (title === app.title || title === largest?.title ? '' : ` · ${title}`);
  return {
    // Назва й підпис списку процесів сторінки програми: сторінка — шаблон, своїх даних не має.
    title: app.title,
    footer: app.title === 'node' ? 'node, bun і deno — за проєктом: папкою, з якої запущено процес.' : 'Процеси з однією назвою — разом.',
    // Плитки сторінки програми: число без одиниці (одиниця — у шапці плитки).
    tile: { bytes: formatGb(app.bytes).replace(' ГБ', ''), processes: String(app.processes), uptime: memoryAppUptime(app, now) },
    total: formatGb(app.bytes),
    totalHint: `${app.processes} ${pluralUk(app.processes, PROCESS_FORMS)}`,
    largest: largest ? formatGb(largest.bytes) : '—',
    largestHint: largest ? `${largest.title}${largest.group === largest.title ? '' : groupHint(largest.group)}` : '',
    groups: app.groups.map((group, index) => ({
      id: group.title,
      label: group.title,
      value: formatGb(group.bytes),
      tone: tone(group.title, index),
      share: totalBytes > 0 ? group.bytes / totalBytes : 0,
      ...opens(group),
      hint: [`${group.processes} ${pluralUk(group.processes, PROCESS_FORMS)}`, group.largest && group.processes > 1 && group.largest.title !== group.title ? `найбільший ${group.largest.title} ${formatGb(group.largest.bytes)}` : null]
        .filter(Boolean)
        .join(' · '),
    })),
    slices: app.groups.map((group, index) => ({
      id: group.title,
      label: group.title,
      value: group.bytes,
      valueLabel: formatGb(group.bytes),
      tone: tone(group.title, index),
      hint: group.processes > 1 ? String(group.processes) : undefined,
      ...opens(group),
    })) as unknown as LiveValue,
    group: Object.fromEntries(app.groups.map((group) => [group.key, memoryGroupLive(group, now)])),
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

/** Найстаріший процес програми, години: «3,5»; невідомо — «—». */
export function memoryAppUptimeHours(app: MemoryApp, now: number): number | null {
  const started = app.groups.flatMap((group) => group.members.map((member) => member.startedAt ?? Number.POSITIVE_INFINITY));
  const oldest = Math.min(...started);
  return Number.isFinite(oldest) ? Math.max(0, (now - oldest * 1000) / 3_600_000) : null;
}

function memoryAppUptime(app: MemoryApp, now: number): string {
  const hours = memoryAppUptimeHours(app, now);
  return hours === null ? '—' : hours.toLocaleString('uk-UA', { maximumFractionDigits: hours < 10 ? 1 : 0 });
}
