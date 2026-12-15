import type { UiChartPeriod, UiDataQuery, UiDataSpec, UiList, UiTone } from '@macontrol/contracts';
import { MB, type TrafficDataName, trafficAppKey, trafficAppRoute, trafficDataSource } from '../constants/traffic';
import type { TrafficAppLimitEntity } from '../entities/traffic-app-limit.entity';
import type { TrafficAppUsage, TrafficDays } from '../types/traffic-usage.types';
import { formatTrafficBytes, formatTrafficLimit, trafficBytesTile } from './format-traffic-bytes';
import { trafficCompare } from './traffic-compare';

/**
 * Значення джерела — пропи одного вузла, а вузол обирає свою частину запитом `part`: клієнт кладе `value` у вузол як є.
 * Частини рахуються ліниво: графік програми не рахується, поки його не попросили. Статистика не стейт: ці значення
 * лише тут, у `traffic.view` чисел немає.
 */
export type TrafficParts = Record<string, () => unknown>;

/** Частина за запитом; невідома частина чи її немає в запиті — `null` (вузол не малюється). */
export function trafficPart(parts: TrafficParts | null, query: UiDataQuery): unknown {
  const read = parts && typeof query.part === 'string' ? parts[query.part] : undefined;
  return read ? read() : null;
}

/** Конфіг даних вузла: джерело, частина і власні параметри вузла (`id` ліміту); фільтри предків (`key`) додаються самі. */
export const trafficData = (name: TrafficDataName, part: string, query: UiDataQuery = {}): UiDataSpec => ({ source: trafficDataSource(name), query: { part, ...query } });

/** Кольори програм по черзі, як шматки кола в «Памʼяті». */
const APP_TONES: UiTone[] = ['accent', 'indigo', 'green', 'yellow', 'orange'];

/** Показник зі значенням, одиницею й порівнянням з учора — пропи рядка `row`. */
function figure(bytes: number, before: number, trend?: 'down') {
  const tile = trafficBytesTile(bytes);
  return { value: tile.value, unit: tile.unit, compare: trafficCompare(bytes, before, trend) };
}

export interface TrafficOverviewContext {
  days: TrafficDays;
  apps: TrafficAppUsage[];
  /** Ліміт дорогих мереж у МБ або `null` — без ліміту. */
  costlyLimit: number | null;
  /** Фільтр «Програми сьогодні» (налаштування `apps.*`): скільки (null — усі) і від якого обсягу, байти. */
  filter: { count: number | null; minBytes: number };
}

/** `traffic.overview`: ліміт дорогих мереж, підсумок дня з порівнянням з учора, «Програми сьогодні» списком. */
export function trafficOverviewParts({ days, apps, costlyLimit, filter }: TrafficOverviewContext): TrafficParts {
  const { today, yesterday } = days;
  const limitMb = costlyLimit ?? 0;
  // Частка — від усього трафіку дня, як у «Памʼяті»: смужка рядка показує, скільки з'їла саме ця програма.
  const dayTotal = today.in + today.out || apps.reduce((sum, app) => sum + app.in + app.out, 0) || 1;
  // Фільтр рахує сервер (скільки і від якого обсягу); порядок — клієнт (`sorting` списку).
  const shown = () => apps.filter((app) => app.in + app.out >= filter.minBytes).slice(0, filter.count ?? undefined);
  return {
    limit: () => ({
      value: Math.round(today.costly / MB),
      max: limitMb || 1,
      valueLabel: limitMb > 0 ? `${formatTrafficBytes(today.costly)} з ${formatTrafficLimit(limitMb)}` : formatTrafficBytes(today.costly),
    }),
    in: () => figure(today.in, yesterday.in),
    out: () => figure(today.out, yesterday.out),
    costly: () => figure(today.costly, yesterday.costly, 'down'),
    'apps.more': () => {
      const hidden = apps.length - shown().length;
      return hidden > 0 ? { label: `ще ${hidden} сховано фільтром` } : null;
    },
    'apps.list': () => {
      const items: UiList['items'] = shown().map((app, index) => ({
        id: app.name,
        label: app.name,
        tone: APP_TONES[index % APP_TONES.length],
        share: (app.in + app.out) / dayTotal,
        value: formatTrafficBytes(app.in + app.out),
        hint: `↓ ${formatTrafficBytes(app.in)} · ↑ ${formatTrafficBytes(app.out)}${app.costly ? ` · ${formatTrafficBytes(app.costly)} через дорогу мережу` : ''}`,
        open: trafficAppRoute(app.name),
        data: { total: app.in + app.out, in: app.in, out: app.out },
      }));
      // Порожній список через фільтр — не «нічого не пораховано»: є програми, але всі менші за поріг.
      const hidden = apps.length - items.length;
      return { items, empty: apps.length === 0 ? 'Ще нічого не пораховано' : `Сьогодні жодна програма не набрала стільки — ${hidden} сховано фільтром` };
    },
  };
}

export interface TrafficAppContext {
  apps: TrafficAppUsage[];
  /** Програми за вчора: порівняння на сторінці програми. */
  yesterdayApps: TrafficAppUsage[];
  /** Графік програми за періоди (з кешем у сервісі). */
  stats: (name: string) => UiChartPeriod[];
}

const str = (value: unknown): string => (typeof value === 'string' ? value : '');

/** `traffic.app` `{ key, part }`: плитки з порівнянням з учора, графік і поділ на дорогі / безкоштовні мережі. Програми немає за день — `null`. */
export function trafficAppParts({ apps, yesterdayApps, stats }: TrafficAppContext, query: UiDataQuery): TrafficParts | null {
  const key = str(query.key);
  const app = apps.find((candidate) => trafficAppKey(candidate.name) === key);
  if (!app) return null;
  const before = yesterdayApps.find((candidate) => candidate.name === app.name) ?? { in: 0, out: 0, costly: 0 };
  const total = app.in + app.out;
  const free = Math.max(0, total - app.costly);
  return {
    in: () => figure(app.in, before.in),
    out: () => figure(app.out, before.out),
    costly: () => figure(app.costly, before.costly, 'down'),
    stats: () => ({ periods: stats(app.name) }),
    nets: () => ({
      items: [
        { id: 'costly', label: 'Дорогі', tone: 'orange', share: total ? app.costly / total : 0, value: formatTrafficBytes(app.costly) },
        { id: 'free', label: 'Безкоштовні', tone: 'green', share: total ? free / total : 0, value: formatTrafficBytes(free) },
      ] satisfies UiList['items'],
    }),
  };
}

/** `traffic.limits` `{ id, part }`: смуга використання ліміту програми (значення і підпис). Ліміту немає — `null`. */
export function trafficLimitParts(limits: TrafficAppLimitEntity[], apps: TrafficAppUsage[], query: UiDataQuery): TrafficParts | null {
  const limit = limits.find((candidate) => String(candidate.id) === String(query.id));
  if (!limit) return null;
  const app = apps.find((candidate) => candidate.name === limit.app);
  const used = app ? app.in + app.out : 0;
  const label = `${formatTrafficBytes(used)} з ${formatTrafficLimit(limit.limitMb)}`;
  return {
    used: () => ({ value: Math.round(used / MB), valueLabel: label }),
  };
}
