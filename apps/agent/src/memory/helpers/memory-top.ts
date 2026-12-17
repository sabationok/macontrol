import type { UiItemEntry, UiMenuItem } from '@macontrol/contracts';
import { MEMORY_MODULE, MEMORY_REST_PAGE, MEMORY_SYSTEM_PAGE, memoryAppRoute } from '../constants/memory';
import type { MemoryApp } from '../types/memory-sample.types';
import type { MemoryClosePolicy, MemoryTopTotals } from '../types/memory-view.types';
import { memoryAppUptimeHours } from './memory-view';
import { formatGb } from './format-gb';
import { pluralUk } from './plural-uk';

/**
 * `memory.overview` (частина `top.*`): картки програм для web і для Mac, обидві з переходом на сторінку програми. `badges` — розмір і
 * тренд програми.
 */
export function memoryTopLive(
  top: MemoryApp[],
  badges: (key: string) => AppBadge,
  close: MemoryClosePolicy,
  filter: { count: number | null; minBytes: number },
  totals: MemoryTopTotals,
): Record<string, unknown> {
  const shown = top.filter((app) => app.bytes >= filter.minBytes).slice(0, filter.count ?? undefined);
  const shownKeys = new Set(shown.map((app) => app.key));
  const hidden = top.filter((app) => !shownKeys.has(app.key));
  const now = Date.now();
  return {
    web: shown.map((app) => appEntry(app, 'web', badges(app.key), close, now)),
    mac: shown.map((app) => appEntry(app, 'mac', badges(app.key), close, now)),
    // Закривальні рядки — окремо від списку, що сортується й шукається: інакше вони змішались би з програмами.
    // Програми, що сховав фільтр: ті самі картки, що й у списку, для сторінки «Решта».
    rest: { web: hidden.map((app) => appEntry(app, 'web', badges(app.key), close, now)), mac: hidden.map((app) => appEntry(app, 'mac', badges(app.key), close, now)) },
    totals: { web: closingRows('memory-top', hidden, totals), mac: closingRows('memory-app', hidden, totals) },
  };
}

/** Два закривальні рядки: програми, що сховав фільтр (лише якщо є), і система (привʼязана + стиснена); обидва відкривають свою сторінку, дій немає. */
function closingRows(prefix: string, hidden: MemoryApp[], { wiredBytes, compressedBytes }: MemoryTopTotals): UiItemEntry[] {
  const rows: UiItemEntry[] = [];
  if (hidden.length > 0) {
    const bytes = hidden.reduce((sum, app) => sum + app.bytes, 0);
    rows.push({ id: `${prefix}-rest`, title: `Решта · ${hidden.length} ${pluralUk(hidden.length, ['програма', 'програми', 'програм'])}`, open: MEMORY_REST_PAGE, status: { label: formatGb(bytes), tone: 'gray' } });
  }
  if (wiredBytes !== undefined && compressedBytes !== undefined) {
    rows.push({ id: `${prefix}-system`, title: 'Система', open: MEMORY_SYSTEM_PAGE, status: { label: formatGb(wiredBytes + compressedBytes), tone: 'gray' } });
  }
  return rows;
}

/** Розмір і тренд програми на картці. */
type AppBadge = Pick<UiItemEntry, 'status' | 'comment' | 'tags'>;

/** Програма зі списку: розмір і тренд; «Закрити…» з підтвердженням, крім MaControl. */
function appEntry(app: MemoryApp, scope: 'web' | 'mac', badge: AppBadge, close: MemoryClosePolicy, now: number): UiItemEntry {
  const closable = !app.self && app.bundlePath !== null;
  return {
    id: scope === 'web' ? `memory-top-${app.key}` : `memory-app-${app.key}`,
    title: app.title,
    // Лише розмір і тренд: решта живих даних програми належить її сторінці, не картці.
    ...(badge.status ? { status: badge.status } : {}),
    ...(badge.comment ? { comment: badge.comment } : {}),
    ...(badge.tags ? { tags: badge.tags } : {}),
    // Сирий розмір для порядку списку на клієнті; закриття — очікування на всій картці.
    ...(scope === 'web' ? { data: { bytes: app.bytes, processes: app.processes, uptime: memoryAppUptimeHours(app, now) ?? 0 }, pending: 'row' as const } : {}),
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
