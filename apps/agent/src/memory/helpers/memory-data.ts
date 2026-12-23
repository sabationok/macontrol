import type { UiChartMeasure, UiChartPeriod, UiDataQuery, UiItemEntry } from '@macontrol/contracts';
import { formatCpu } from './format-cpu';
import { memoryAppBadge, memoryAppDetail, memoryBars, memoryCpuBar, memoryDonut, memoryEventItems, memoryGroupDetail, memoryNotice } from './memory-view';
import type { MemoryRowTrendLookup } from './memory-group-view';
import { formatGb } from './format-gb';
import { memoryTopLive, type MemoryTopLive, type MemoryTopFilter } from './memory-top';
import type { MemoryClosePolicy, MemoryView } from '../types/memory-view.types';
import { MEMORY_TOP_COUNT } from '../constants/memory';

/**
 * Значення джерела — пропи одного вузла, а вузол обирає свою частину запитом `part`: клієнт кладе `value` у вузол як є.
 * Частини рахуються ліниво: графік і рядки з трендами не рахуються, поки їх не попросили.
 */
export type MemoryParts = Record<string, () => unknown>;

/** Частина за запитом; невідома частина або `null` у запиті — `null` (вузол показує «немає даних»). */
export function memoryPart(parts: MemoryParts, query: UiDataQuery): unknown {
  const read = typeof query.part === 'string' ? parts[query.part] : undefined;
  return read ? read() : null;
}

const str = (value: unknown): string => (typeof value === 'string' ? value : '');

export interface MemoryOverviewContext {
  view: MemoryView;
  close: MemoryClosePolicy;
  filter: MemoryTopFilter;
  /** Графік усієї памʼяті за періоди (`MemoryService.totalStats`); без нього частина `total.stats` — `null`. */
  totalStats?: () => unknown;
  /** Графік процесора за періоди (`MemoryService.cpuStats`). */
  cpuStats?: () => unknown;
  /** Графік свопу за періоди (`MemoryService.swapStats`). */
  swapStats?: () => unknown;
}

/** `memory.overview`: плашка, смужки (процесор, памʼять, своп), «Найбільше їдять» і «Програми», «Найбільше їдять» списком і колом. Заміру немає — смужки, список і коло `null`. */
export function memoryOverviewParts({ view, close, filter, totalStats, cpuStats, swapStats }: MemoryOverviewContext): MemoryParts {
  const bars = memoryBars(view);
  const top = (everything = false) => {
    if (!view.sample) return null;
    const badges = new Map(view.sample.top.map((app) => [app.key, memoryAppBadge(view, app)]));
    return memoryTopLive(view.sample.top, (key) => badges.get(key) ?? {}, close, everything ? { count: null, minBytes: 0 } : filter, view.sample);
  };
  /** Частина-список: кожен клієнт бере свої картки. */
  const entries = (pick: (live: MemoryTopLive) => Record<'web' | 'mac', UiItemEntry[]>, scope: 'web' | 'mac', everything = false) => () => {
    const live = top(everything);
    return live ? { items: pick(live)[scope] } : null;
  };
  const kernelEntries = (scope: 'web' | 'mac') => () => {
    const live = top(true);
    return live ? { items: live.byMemory[scope].filter((entry) => entry.title === 'kernel_task') } : null;
  };
  return {
    notice: () => memoryNotice(view),
    used: () => bars?.used ?? null,
    swap: () => bars?.swap ?? null,
    compressed: () => bars?.compressed ?? null,
    'total.stats': () => (totalStats ? { periods: totalStats() } : null),
    'cpu.stats': () => (cpuStats ? { periods: cpuStats() } : null),
    'swap.stats': () => (swapStats ? { periods: swapStats() } : null),
    cpu: () => memoryCpuBar(view),
    // Web сортує сам (памʼять, процесор…), тож бере всі програми й обрізає до `count` уже за вибраним порядком.
    'top.web': () => {
      const live = top();
      return live ? { items: live.all.web, ...(filter.count ? { limit: filter.count } : {}) } : null;
    },
    'top.mac': entries((live) => live.byMemory, 'mac'),
    'top.all.web': entries((live) => live.allRow, 'web'),
    'top.all.mac': entries((live) => live.allRow, 'mac'),
    'apps.web': entries((live) => live.all, 'web'),
    'apps.mac': entries((live) => live.all, 'mac'),
    'apps.system.web': entries((live) => live.system, 'web'),
    'apps.system.mac': entries((live) => live.system, 'mac'),
    'system.wired': () => (view.sample?.wiredBytes !== undefined ? { value: formatGb(view.sample.wiredBytes) } : null),
    'system.compressed': () => (view.sample ? { value: formatGb(view.sample.compressedBytes) } : null),
    // kernel_task, якщо він є в замірі: єдина програма, що належить системі.
    'system.kernel.web': kernelEntries('web'),
    'system.kernel.mac': kernelEntries('mac'),
    ...memoryOthersParts(view, top),
    'top.donut': () => {
      if (!view.sample) return null;
      const donut = memoryDonut(view) as { slices: unknown[]; total: number; center: string; caption: string; free: string };
      return { slices: donut.slices, total: donut.total, center: donut.center, caption: donut.caption, restValueLabel: donut.free };
    },
  };
}

/**
 * «Інші й система» (шматок кола без своєї програми): плитки решти зайнятої памʼяті й списки — програми, що не влізли в
 * коло, тим самим порядком і картками, що й «Програми». Системна частина — частини `system.*` вище.
 */
function memoryOthersParts(view: MemoryView, top: (everything?: boolean) => MemoryTopLive | null): MemoryParts {
  const shown = () => new Set((view.sample?.top ?? []).slice(0, MEMORY_TOP_COUNT).map((app) => app.key));
  const rest = () => (view.sample?.top ?? []).filter((app) => !shown().has(app.key));
  const others = (scope: 'web' | 'mac') => () => {
    const live = top(true);
    if (!live) return null;
    const prefix = scope === 'web' ? 'memory-top-' : 'memory-app-';
    const keep = new Set(rest().map((app) => `${prefix}${app.key}`));
    return { items: live.all[scope].filter((entry) => keep.has(entry.id)) };
  };
  return {
    'others.tile.bytes': () => {
      const sample = view.sample;
      if (!sample) return null;
      const used = [...shown()].reduce((sum, key) => sum + (sample.top.find((app) => app.key === key)?.bytes ?? 0), 0);
      return { value: formatGb(Math.max(0, sample.usedBytes - used)).replace(' ГБ', '') };
    },
    'others.tile.processes': () => (view.sample ? { value: String(rest().reduce((sum, app) => sum + app.processes, 0)) } : null),
    'others.tile.cpu': () => {
      const cpu = rest().reduce((sum, app) => sum + (app.cpu ?? 0), 0);
      return view.sample ? { value: formatCpu(cpu) ?? '0%' } : null;
    },
    'others.web': others('web'),
    'others.mac': others('mac'),
  };
}

function summaryParts(detail: Record<string, unknown>): MemoryParts {
  const tile = detail.tile as { bytes: string; processes: string; uptime: string; cpu?: string };
  return {
    'tile.bytes': () => ({ value: tile.bytes }),
    'tile.processes': () => ({ value: tile.processes }),
    'tile.uptime': () => ({ value: tile.uptime }),
    ...(tile.cpu !== undefined ? { 'tile.cpu': () => ({ value: tile.cpu }) } : {}),
  };
}

/** `memory.app` `{ key, part }`: плитки, графік, процеси групами списком і колом. Програми немає в замірі — `null`. */
export function memoryAppParts(view: MemoryView, query: UiDataQuery, now: number, stats: (key: string, now: number) => unknown, cpuStats: (key: string, now: number) => unknown): MemoryParts | null {
  const app = view.sample?.top.find((candidate) => candidate.key === str(query.key));
  if (!app) return null;
  const detail = memoryAppDetail(app, view.sample?.totalBytes ?? 0, now);
  return {
    ...summaryParts(detail),
    stats: () => {
      const memory = stats(app.key, now) as UiChartPeriod[];
      const measures: UiChartMeasure[] = [
        { id: 'memory', label: 'Памʼять', format: 'number', tone: 'yellow', periods: memory },
        { id: 'cpu', label: 'Процесор', format: 'percent', tone: 'accent', periods: cpuStats(app.key, now) as UiChartPeriod[] },
      ];
      // TODO(cleanup): `periods` — памʼять для Mac-аппки, поки вона не малює `measures`; потім прибрати.
      return { measures, periods: memory };
    },
    'groups.footer': () => ({ footer: detail.footer }),
    'groups.list': () => ({ items: detail.groups }),
    'groups.donut': () => ({ slices: detail.slices, center: detail.total, caption: detail.totalHint }),
  };
}

/** `memory.group` `{ key, group, part }`: плитки, графік, склад, процеси списком і колом; тренди рядків — лише тут. */
export function memoryGroupParts(
  view: MemoryView,
  query: UiDataQuery,
  now: number,
  stats: (appKey: string, groupKey: string, now: number) => unknown,
  rowTrend: MemoryRowTrendLookup,
): MemoryParts | null {
  const app = view.sample?.top.find((candidate) => candidate.key === str(query.key));
  if (!app) return null;
  const groupKey = str(query.group);
  const detail = memoryGroupDetail(app, groupKey, now, rowTrend);
  if (!detail) return null;
  return {
    ...summaryParts(detail),
    stats: () => ({ periods: stats(app.key, groupKey, now) }),
    own: () => ({ value: detail.own, hint: detail.ownHint }),
    tooling: () => ({ value: detail.tooling, hint: detail.toolingHint }),
    'processes.list': () => ({ items: detail.items }),
    'processes.donut': () => ({ slices: detail.slices, center: detail.total, caption: detail.totalHint }),
  };
}

/** `memory.events`: рядки «Історії». */
export function memoryEventsValue(view: MemoryView): { items: unknown[] } {
  return { items: memoryEventItems(view) };
}

/** Назви програм і їхніх груп для заголовка сторінки-шаблону (`memory.view.names`): рядки, не числа. */
export function memoryNames(view: MemoryView): Record<string, { title: string; groups: Record<string, string> }> {
  return Object.fromEntries((view.sample?.top ?? []).map((app) => [app.key, { title: app.title, groups: Object.fromEntries(app.groups.map((group) => [group.key, group.title])) }]));
}

/** Чи є показ процесора програми за ключем (`memory.view.cpu`): за ним `show` рядка «Процесор» сторінки програми. */
export function memoryCpuFlags(view: MemoryView): Record<string, 'yes' | 'none'> {
  return Object.fromEntries((view.sample?.top ?? []).map((app) => [app.key, formatCpu(app.cpu) ? 'yes' : 'none']));
}
