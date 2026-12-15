import type { UiItemEntry, UiMenuItem } from '@macontrol/contracts';
import { MEMORY_MODULE, memoryAppRoute } from '../constants/memory';
import type { MemoryApp } from '../types/memory-sample.types';
import type { MemoryClosePolicy } from '../types/memory-view.types';
import { memoryAppUptimeHours } from './memory-view';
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
): Record<string, unknown> {
  const shown = top.filter((app) => app.bytes >= filter.minBytes).slice(0, filter.count ?? undefined);
  const hidden = top.length - shown.length;
  const now = Date.now();
  return {
    web: shown.map((app) => appEntry(app, 'web', badges(app.key), close, now)),
    mac: shown.map((app) => appEntry(app, 'mac', badges(app.key), close, now)),
    more: hidden > 0 ? `ще ${hidden} ${pluralUk(hidden, ['програма', 'програми', 'програм'])} сховано фільтром` : null,
  };
}

/** Розмір і тренд програми на картці. */
type AppBadge = Pick<UiItemEntry, 'status' | 'comment'>;

/** Програма зі списку: розмір і тренд; «Закрити…» з підтвердженням, крім MaControl. */
function appEntry(app: MemoryApp, scope: 'web' | 'mac', badge: AppBadge, close: MemoryClosePolicy, now: number): UiItemEntry {
  const closable = !app.self && app.bundlePath !== null;
  return {
    id: scope === 'web' ? `memory-top-${app.key}` : `memory-app-${app.key}`,
    title: app.title,
    // Лише розмір і тренд: решта живих даних програми належить її сторінці, не картці.
    ...(badge.status ? { status: badge.status } : {}),
    ...(badge.comment ? { comment: badge.comment } : {}),
    // Сирий розмір для порядку списку на клієнті; закриття — очікування на всій картці.
    ...(scope === 'web' ? { data: { bytes: app.bytes, processes: app.processes, uptime: memoryAppUptimeHours(app, now) ?? 0 }, pending: 'row' as const } : {}),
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
