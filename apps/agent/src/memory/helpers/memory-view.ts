import type { UiDonutSlice, UiList, UiMetric, UiStatusBadge, UiTone } from '@macontrol/contracts';
import { MEMORY_CPU_ALERT_PERCENT, MEMORY_CPU_HIGH_PERCENT, MEMORY_OTHERS_PAGE, MEMORY_OTHERS_TITLE, MEMORY_TOP_COUNT, memoryAppRoute, memoryGroupRoute } from '../constants/memory';
import { memoryGroupView, memorySummaryTile, memoryUptimeHours, sortData, type MemoryRowTrendLookup } from './memory-group-view';
import { formatHhmm } from '../../common/format-hhmm';
import type { MemoryEventEntity } from '../entities/memory-event.entity';
import type { MemoryEventKind } from '../types/memory-event.types';
import type { MemoryApp, MemoryPressure } from '../types/memory-sample.types';
import type { MemoryView } from '../types/memory-view.types';
import type { AppTrend } from './app-trend';
import { dayTimeLabel } from './day-time-label';
import { formatCpu } from './format-cpu';
import { formatGb, formatGbOf, toGb } from './format-gb';
import { PRESSURE_LABEL } from './pressure';
import { pluralUk } from './plural-uk';

const PROCESS_FORMS = ['процес', 'процеси', 'процесів'] as const;
/** Програма від стількох ГБ — червоний бейдж. */
const BIG_APP_GB = 8;
/** Кольори шматків кола по черзі; решта й «Інші» — сірі. */
const SLICE_TONES: UiTone[] = ['accent', 'indigo', 'green', 'yellow', 'orange'];
const KIND_LABEL: Record<Exclude<MemoryEventKind, 'pressure'>, string> = { bigApp: 'велика програма', swapFull: 'своп', closed: 'закрито' };

/** `memory.live`: сирий тиск — за ним `show` плашки й рядків. `none` — заміру ще немає. */
export function memoryRaw({ sample, cpu }: MemoryView): { pressure: MemoryPressure | 'none'; cpu: 'yes' | 'none' } {
  return { pressure: sample?.pressure ?? 'none', cpu: cpu ? 'yes' : 'none' };
}

/** Плашка тиску (`memory.overview`, частина `notice`): рівень, найбільша програма, своп, час попередження. */
export function memoryNotice(view: MemoryView): Record<string, unknown> {
  const pressure = view.sample?.pressure ?? 'normal';
  return {
    variant: pressure === 'red' ? 'error' : 'warn',
    icon: pressure === 'red' ? { symbol: 'exclamationmark.octagon.fill', tone: 'red' } : { symbol: 'exclamationmark.triangle.fill', tone: 'yellow' },
    title: `Тиск на памʼять: ${PRESSURE_LABEL[pressure]}`,
    text: noticeText(view),
  };
}

/** Смужки «Зайнято», «Своп» і «Стиснуто» (`memory.overview`); заміру немає — `null`. */
export function memoryBars(view: MemoryView): { used: Record<string, unknown>; swap: Record<string, unknown>; compressed: Record<string, unknown> } | null {
  const { sample } = view;
  if (!sample) return null;
  const swapGrowing = view.swapTrend === 'up';
  return {
    used: { value: toGb(sample.usedBytes), max: toGb(sample.totalBytes), valueLabel: formatGbOf(sample.usedBytes, sample.totalBytes) },
    swap: {
      value: toGb(sample.swapUsedBytes),
      max: sample.swapTotalBytes > 0 ? toGb(sample.swapTotalBytes) : 1,
      valueLabel: sample.swapTotalBytes > 0 ? `${formatGbOf(sample.swapUsedBytes, sample.swapTotalBytes)}${swapGrowing ? ' · росте' : ''}` : 'не використовується',
    },
    compressed: { value: formatGb(sample.compressedBytes) },
  };
}

/**
 * Памʼять, процесор і процеси програми на картці списку: сітка метрик (памʼять росте — помаранчева з «↑», велика —
 * червона; процесор лише з показом; процеси — число або «сервер і воркер» для MaControl).
 * TODO(cleanup): `badges` — те саме значками для Mac-аппки, поки вона не малює `metrics`.
 */
export function memoryAppBadge(view: MemoryView, item: MemoryApp): { metrics: UiMetric[]; badges: UiStatusBadge[] } {
  const grows = (view.trends[item.key] ?? 'flat') === 'up';
  const big = !item.self && toGb(item.bytes) >= BIG_APP_GB;
  const memory = `${grows ? '↑ ' : ''}${formatGb(item.bytes)}`;
  const memoryTone: UiTone | undefined = big ? 'red' : grows ? 'orange' : undefined;
  const cpu = formatCpu(item.cpu);
  const processes = item.self ? 'сервер і воркер' : String(item.processes);
  const metrics: UiMetric[] = [{ label: 'Памʼять', value: memory, ...(memoryTone ? { tone: memoryTone } : {}) }];
  if (cpu) metrics.push({ label: 'Процесор', value: cpu, tone: 'accent' });
  metrics.push({ label: 'Процеси', value: processes });
  const badges: UiStatusBadge[] = [{ label: memory, tone: memoryTone ?? 'gray' }];
  if (cpu) badges.push({ label: cpu, tone: 'accent' });
  if (item.self || item.processes > 1) badges.push({ label: item.self ? processes : `${item.processes} ${pluralUk(item.processes, PROCESS_FORMS)}`, tone: 'gray' });
  return { metrics, badges };
}

/** Рядки «Історії»: події за 30 днів, найновіші першими. */
export function memoryEventItems(view: MemoryView): UiList['items'] {
  return view.events.map(eventItem);
}

/** Коло «Найбільше їдять»: програми зі списку, «Інші й система» до зайнятого, решта до всієї памʼяті — «Вільно». */
export function memoryDonut(view: MemoryView): unknown {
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
  if (rest > 0) slices.push({ id: 'rest', label: 'Інші й система', value: rest, valueLabel: formatGb(rest), tone: 'gray', open: MEMORY_OTHERS_PAGE });
  return {
    slices: slices,
    total: sample.totalBytes,
    center: formatGb(sample.usedBytes),
    caption: `з ${formatGb(sample.totalBytes)}`,
    free: formatGb(Math.max(0, sample.totalBytes - sample.usedBytes)),
  };
}

/** `memory.app`: сторінка програми: разом, найбільший процес, групи списком і колом. */
export function memoryAppDetail(app: MemoryApp, totalBytes: number, now: number): Record<string, unknown> {
  const opens = (group: MemoryApp['groups'][number]) => (group.title !== MEMORY_OTHERS_TITLE ? { open: memoryGroupRoute(app.key, group.key) } : {});
  const tone = (title: string, index: number): UiTone => (title === MEMORY_OTHERS_TITLE ? 'gray' : SLICE_TONES[index % SLICE_TONES.length]);
  return {
    // Назва й підпис списку процесів сторінки програми: сторінка — шаблон, своїх даних не має.
    title: app.title,
    footer: app.title === 'node' ? 'node, bun і deno — за проєктом: папкою, з якої запущено процес.' : 'Процеси з однією назвою — разом.',
    // Плитки сторінки програми: число без одиниці (одиниця — у шапці плитки).
    tile: { ...memorySummaryTile(app.bytes, app.processes, memoryAppUptimeHours(app, now)), cpu: formatCpu(app.cpu) ?? undefined },
    total: formatGb(app.bytes),
    totalHint: `${app.processes} ${pluralUk(app.processes, PROCESS_FORMS)}`,
    groups: app.groups.map((group, index) => ({
      id: group.title,
      label: group.title,
      value: formatGb(group.bytes),
      tone: tone(group.title, index),
      share: totalBytes > 0 ? group.bytes / totalBytes : 0,
      ...opens(group),
      ...(group.title !== MEMORY_OTHERS_TITLE ? { data: sortData(group.bytes, group.cpu) } : {}),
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
    })),
  };
}

/** `memory.group`: сторінка групи процесів програми; рядки з трендами лише за запитом сторінки. Групи немає — `null`. */
export function memoryGroupDetail(app: MemoryApp, groupKey: string, now: number, rowTrend: MemoryRowTrendLookup): Record<string, unknown> | null {
  const group = app.groups.find((candidate) => candidate.key === groupKey);
  if (!group) return null;
  return memoryGroupView(group, now, group.title === MEMORY_OTHERS_TITLE ? undefined : (rowId) => rowTrend(app.key, group.key, rowId));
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
  return memoryUptimeHours(app.groups.flatMap((group) => group.members), now);
}

/**
 * Рядок «Процесор» у «Зараз»: уся зайнятість Mac, % усіх ядер. Підпис — ядра й стан словом; тон за порогами
 * `MEMORY_CPU_*`. Звіту процесора ще не було — `null` (рядок показує «немає даних»).
 */
export function memoryCpuBar(view: MemoryView): { value: number; max: number; valueLabel: string; hint: string; tone: UiTone } | null {
  if (!view.cpu) return null;
  const total = Math.min(100, Math.max(0, view.cpu.total));
  const high = total >= MEMORY_CPU_HIGH_PERCENT;
  return {
    value: total,
    max: 100,
    valueLabel: `${Math.round(total)}%`,
    hint: `${view.cpu.cores} ${pluralUk(view.cpu.cores, ['ядро', 'ядра', 'ядер'])} · ${high ? 'високе' : 'спокійно'}`,
    tone: total >= MEMORY_CPU_ALERT_PERCENT ? 'red' : high ? 'orange' : 'green',
  };
}
