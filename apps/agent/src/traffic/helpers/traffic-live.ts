import { NETWORK_COST_LABEL } from '../../networks';
import type { LiveValue, UiChartPeriod, UiList, UiTone } from '@macontrol/contracts';
import { MB, TRAFFIC_ALERT_AT, TRAFFIC_LIMIT_OFF, TRAFFIC_WARN_AT, trafficAppKey, trafficAppRoute } from '../constants/traffic';
import type { TrafficAppLimitEntity } from '../entities/traffic-app-limit.entity';
import type { TrafficNetwork } from '../types/traffic-report.types';
import type { TrafficAppUsage, TrafficDays } from '../types/traffic-usage.types';
import { formatTrafficBytes, formatTrafficLimit, trafficBytesTile } from './format-traffic-bytes';
import { trafficCompare } from './traffic-compare';

/** Кольори програм по черзі, як шматки кола в «Памʼяті». */
const APP_TONES: UiTone[] = ['accent', 'indigo', 'green', 'yellow', 'orange'];

export interface TrafficLiveInput {
  network: TrafficNetwork;
  economy: boolean;
  /** Ліміт дорогих мереж у МБ або `off`. */
  costlyLimit: string;
  /** Лічильник програм присилає звіти. */
  counting: boolean;
  days: TrafficDays;
  apps: TrafficAppUsage[];
  /** Програми за вчора: порівняння на сторінці програми. */
  yesterdayApps: TrafficAppUsage[];
  limits: TrafficAppLimitEntity[];
  /** Фільтр «Програми сьогодні» (налаштування `apps.*`): скільки (null — усі) і від якого обсягу, байти. */
  filter: { count: number | null; minBytes: number };
  /** Графік програми за періоди (з кешем у сервісі). */
  appStats: (name: string) => UiChartPeriod[];
}

/** Тон частки ліміту: як у progress (`warnAt` / `alertAt`), щоб статус рядка і смуга казали одне. */
function shareTone(used: number, limit: number): UiTone {
  const share = limit > 0 ? used / limit : 0;
  return share >= TRAFFIC_ALERT_AT ? 'red' : share >= TRAFFIC_WARN_AT ? 'orange' : 'green';
}

/** Id рядків ліміту програми: і на сторінці, і в `live.traffic.*`. */
export function trafficLimitKey(limit: Pick<TrafficAppLimitEntity, 'id'>): string {
  return `limit-${limit.id}`;
}

/**
 * `live.traffic.*`: усе, що на сторінках «Трафіку» міняється з кожним звітом лічильника (мережа, підсумки, програми,
 * використання лімітів). Структура сторінок від цього не міняється.
 */
export function trafficLive(input: TrafficLiveInput): Record<string, LiveValue> {
  const { network, economy, costlyLimit, days, apps, limits, filter } = input;
  const { today, yesterday } = days;
  const live: Record<string, LiveValue> = {};

  const name = network.name ?? 'невідома';
  live.networkTitle = network.cost ? `Мережа: ${name} · вартість ${NETWORK_COST_LABEL[network.cost].toLowerCase()}` : `Мережа: ${name}`;
  live.networkVariant = network.costly === true ? 'warn' : 'info';
  live.networkText =
    network.costly === null
      ? 'Мережу ще не впізнано (воркер не сказав адресу роутера): весь трафік рахується як безкоштовний.'
      : economy
        ? 'Економ-режим увімкнено: ліміти діють.'
        : network.costly
          ? 'Економ-режим вимкнено: трафік лише рахується.'
          : 'Вартість низька чи не вказана: ліміти тут не діють.';
  live.counter = input.counting ? 'on' : 'off';

  const limitMb = costlyLimit === TRAFFIC_LIMIT_OFF ? 0 : Number(costlyLimit);
  live.costlyLimit = limitMb > 0 ? 'on' : 'off';
  live.costlyUsed = Math.round(today.costly / MB);
  live.costlyMax = limitMb || 1;
  live.costlyLabel = limitMb > 0 ? `${formatTrafficBytes(today.costly)} з ${formatTrafficLimit(limitMb)}` : formatTrafficBytes(today.costly);

  live.inValue = trafficBytesTile(today.in).value;
  live.inUnit = trafficBytesTile(today.in).unit;
  live.inCompare = trafficCompare(today.in, yesterday.in);
  live.outValue = trafficBytesTile(today.out).value;
  live.outUnit = trafficBytesTile(today.out).unit;
  live.outCompare = trafficCompare(today.out, yesterday.out);
  live.costlyValue = trafficBytesTile(today.costly).value;
  live.costlyUnit = trafficBytesTile(today.costly).unit;
  live.costlyCompare = trafficCompare(today.costly, yesterday.costly, 'down');

  // Частка — від усього трафіку дня, як у «Памʼяті»: смужка рядка показує, скільки з'їла саме ця програма.
  const dayTotal = today.in + today.out || apps.reduce((sum, app) => sum + app.in + app.out, 0) || 1;
  // Фільтр рахує сервер (скільки і від якого обсягу); порядок — клієнт (`sorts` списку).
  const shown = apps.filter((app) => app.in + app.out >= filter.minBytes).slice(0, filter.count ?? undefined);
  const items: UiList['items'] = shown.map((app, index) => ({
    id: app.name,
    label: app.name,
    tone: APP_TONES[index % APP_TONES.length],
    share: (app.in + app.out) / dayTotal,
    value: formatTrafficBytes(app.in + app.out),
    hint: `↓ ${formatTrafficBytes(app.in)} · ↑ ${formatTrafficBytes(app.out)}${app.costly ? ` · ${formatTrafficBytes(app.costly)} через дорогу мережу` : ''}`,
    open: trafficAppRoute(app.name),
    data: { total: app.in + app.out, in: app.in, out: app.out },
  }));
  live.apps = items;
  const hidden = apps.length - shown.length;
  live.appsMore = hidden > 0 ? `ще ${hidden} сховано фільтром` : null;
  live.app = trafficAppsLive(input);

  const byName = new Map(apps.map((app) => [app.name, app]));
  for (const limit of limits) {
    const app = byName.get(limit.app);
    const used = app ? app.in + app.out : 0;
    const key = trafficLimitKey(limit);
    live[`${key}-status`] = { label: `${formatTrafficBytes(used)} з ${formatTrafficLimit(limit.limitMb)}`, tone: shareTone(used / MB, limit.limitMb) };
    live[`${key}-used`] = Math.round(used / MB);
    live[`${key}-label`] = `${formatTrafficBytes(used)} з ${formatTrafficLimit(limit.limitMb)}`;
  }
  return live;
}

/** `live.traffic.app.<key>`: сторінка кожної програми дня — плитки з порівнянням з учора, мережі, графік. */
function trafficAppsLive({ apps, yesterdayApps, limits, appStats }: TrafficLiveInput): Record<string, LiveValue> {
  const yesterday = new Map(yesterdayApps.map((app) => [app.name, app]));
  const limitOf = new Map(limits.map((limit) => [limit.app, String(limit.limitMb)]));
  return Object.fromEntries(
    apps.map((app) => {
      const before = yesterday.get(app.name) ?? { in: 0, out: 0, costly: 0 };
      const total = app.in + app.out;
      const free = Math.max(0, total - app.costly);
      const nets: UiList['items'] = [
        { id: 'costly', label: 'Дорогі', tone: 'orange', share: total ? app.costly / total : 0, value: formatTrafficBytes(app.costly) },
        { id: 'free', label: 'Безкоштовні', tone: 'green', share: total ? free / total : 0, value: formatTrafficBytes(free) },
      ];
      return [
        trafficAppKey(app.name),
        {
          // Назва й ліміт сторінки програми: сторінка — шаблон, своїх даних не має.
          name: app.name,
          limit: limitOf.get(app.name) ?? TRAFFIC_LIMIT_OFF,
          in: trafficBytesTile(app.in).value,
          inUnit: trafficBytesTile(app.in).unit,
          inCompare: trafficCompare(app.in, before.in),
          out: trafficBytesTile(app.out).value,
          outUnit: trafficBytesTile(app.out).unit,
          outCompare: trafficCompare(app.out, before.out),
          costly: trafficBytesTile(app.costly).value,
          costlyUnit: trafficBytesTile(app.costly).unit,
          costlyCompare: trafficCompare(app.costly, before.costly, 'down'),
          nets,
          stats: appStats(app.name) as unknown as LiveValue,
        },
      ];
    }),
  );
}
