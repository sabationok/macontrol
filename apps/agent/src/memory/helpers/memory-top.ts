import type { UiItemEntry, UiMenuItem } from '@macontrol/contracts';
import { MEMORY_APPS_PAGE, MEMORY_MODULE, MEMORY_SYSTEM_PAGE, memoryAppRoute } from '../constants/memory';
import type { MemoryApp } from '../types/memory-sample.types';
import type { MemoryClosePolicy, MemoryTopTotals } from '../types/memory-view.types';
import { memoryAppUptimeHours } from './memory-view';
import { formatGb } from './format-gb';
import { pluralUk } from './plural-uk';

type Scope = 'web' | 'mac';

/** Що фільтр огляду лишає: `count` програм (null — усі) від `minBytes`. */
export interface MemoryTopFilter {
  count: number | null;
  minBytes: number;
}

/**
 * `memory.overview` (частини `top.*`, `apps.*`): картки програм для web і для Mac, обидві з переходом на сторінку програми.
 * `badges` — значки памʼяті, процесора й числа процесів програми. `byMemory` — «Найбільше їдять» (порядок на клієнті — за `sorting`); `all` — уся вкладка «Програми»; `system` —
 * її закривальний рядок.
 */
export function memoryTopLive(
  top: MemoryApp[],
  badges: (key: string) => AppBadge,
  close: MemoryClosePolicy,
  filter: MemoryTopFilter,
  totals: MemoryTopTotals,
): MemoryTopLive {
  const now = Date.now();
  const entries = (apps: MemoryApp[]) => ({
    web: apps.map((app) => appEntry(app, 'web', badges(app.key), close, now)),
    mac: apps.map((app) => appEntry(app, 'mac', badges(app.key), close, now)),
  });
  const bigEnough = top.filter((app) => app.bytes >= filter.minBytes);
  return {
    byMemory: entries(bigEnough.slice(0, filter.count ?? undefined)),
    all: entries(bigEnough),
    system: { web: systemRow('memory-top', totals), mac: systemRow('memory-app', totals) },
    allRow: { web: [allRow('memory-top', top.length)], mac: [allRow('memory-app', top.length)] },
  };
}

export interface MemoryTopLive {
  byMemory: Record<Scope, UiItemEntry[]>;
  /** Уся вкладка «Програми» (фільтр лише за розміром). */
  all: Record<Scope, UiItemEntry[]>;
  /** «Система» під списком «Програми»; порожньо, коли привʼязана чи стиснена невідома. */
  system: Record<Scope, UiItemEntry[]>;
  /** Рядок «Усі програми ›» під «Найбільше їдять». */
  allRow: Record<Scope, UiItemEntry[]>;
}

/** «Система» (привʼязана + стиснена): відкриває свою сторінку, дій немає. */
function systemRow(prefix: string, { wiredBytes, compressedBytes }: MemoryTopTotals): UiItemEntry[] {
  if (wiredBytes === undefined || compressedBytes === undefined) return [];
  return [{ id: `${prefix}-system`, title: 'Система', open: MEMORY_SYSTEM_PAGE, status: { label: formatGb(wiredBytes + compressedBytes), tone: 'gray' } }];
}

/** «Усі програми ›»: кількість у описі, відкриває вкладку «Програми». */
function allRow(prefix: string, count: number): UiItemEntry {
  return { id: `${prefix}-all`, title: 'Усі програми', subtitle: `${count} ${pluralUk(count, ['програма', 'програми', 'програм'])}`, open: MEMORY_APPS_PAGE };
}

/** Значки картки програми: памʼять, процесор, процеси. */
type AppBadge = Pick<UiItemEntry, 'badges' | 'metrics'>;

/** Програма зі списку: розмір, тренд і процесор; «Закрити…» з підтвердженням, крім MaControl. */
function appEntry(app: MemoryApp, scope: Scope, badge: AppBadge, close: MemoryClosePolicy, now: number): UiItemEntry {
  const closable = !app.self && app.bundlePath !== null;
  return {
    id: scope === 'web' ? `memory-top-${app.key}` : `memory-app-${app.key}`,
    title: app.title,
    // Один рядок: назва, підпис, праворуч значки памʼяті, процесора й процесів; решта живих даних програми — на її сторінці.
    ...(badge.metrics ? { metrics: badge.metrics } : {}),
    ...(badge.badges ? { badges: badge.badges } : {}),
    // Сирі числа для порядку списку на клієнті; закриття — очікування на всій картці.
    ...(scope === 'web' ? { data: { bytes: app.bytes, cpu: app.cpu ?? -1, processes: app.processes, uptime: memoryAppUptimeHours(app, now) ?? 0 }, pending: 'row' as const } : {}),
    ...(app.path ? { subtitle: app.path } : {}),
    open: memoryAppRoute(app.key),
    ...(closable ? { actions: [memoryCloseAction(app, close)] } : {}),
  };
}

/** «Закрити…» програми з підтвердженням: на картці списку і в шапці «Зараз» її сторінки. */
export function memoryCloseAction(app: MemoryApp, close: MemoryClosePolicy): UiMenuItem {
  return {
    id: 'close',
    label: 'Закрити…',
    variant: 'danger',
    action: { module: MEMORY_MODULE, name: 'closeApp', params: { app: app.key } },
    confirm: { title: `Закрити ${app.title}?`, text: closeText(close), ok: 'Закрити' },
  };
}

/** Текст підтвердження «Закрити…» за налаштуваннями `close.*`. */
function closeText({ waitSeconds, force }: MemoryClosePolicy): string {
  return force
    ? `Спершу мʼяко, як ⌘Q. Якщо за ${waitSeconds} с не закриється — примусово, незбережене пропаде.`
    : `Мʼяко, як ⌘Q: програма може спитати про незбережене. Чекаємо ${waitSeconds} с.`;
}
