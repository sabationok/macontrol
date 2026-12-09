import { Injectable } from '@nestjs/common';
import type { AppDicts, LiveValue, UiPage } from '@macontrol/contracts';
import { merge, type Observable } from 'rxjs';
import type { MacModule, ModuleContext, StatusFields } from '../modules/types/mac-module';
import { MB, TRAFFIC_LIMIT_OPTIONS, TRAFFIC_MODULE, trafficAppKey, trafficAppLimitDict } from './constants/traffic';
import {
  TRAFFIC_APPS_ALL,
  TRAFFIC_APPS_COUNT_KEY,
  TRAFFIC_APPS_MIN_KEY,
  TRAFFIC_COSTLY_LIMIT_KEY,
  TRAFFIC_ECONOMY_KEY,
  TRAFFIC_ECONOMY_WHEN_KEY,
  TRAFFIC_SETTINGS,
  type TrafficEconomyWhen,
} from './constants/traffic-settings';
import { buildTrafficAppPage } from './pages/traffic-app-page';
import { formatTrafficBytes } from './helpers/format-traffic-bytes';
import { trafficEconomyActive } from './helpers/traffic-economy';
import { trafficLive } from './helpers/traffic-live';
import { buildTrafficLimitsPage } from './pages/traffic-limits-page';
import { buildTrafficPage } from './pages/traffic-page';
import { buildTrafficNetworksPage } from './pages/traffic-networks-page';
import { buildTrafficNetworkPage } from './pages/traffic-network-page';
import { trafficNetworksLive } from './helpers/traffic-networks-live';
import { trafficNetworkDicts } from './helpers/traffic-network-dicts';
import { NETWORK_KIND_LABEL, NetworksService } from '../networks';
import { TrafficLimitsService } from './services/traffic-limits.service';
import { TrafficService } from './services/traffic.service';
import type { TrafficNetwork } from './types/traffic-report.types';

/**
 * Модуль «Трафік»: скільки з'їли програми за день, по годинах, і ліміти на дорогих мережах (хотспот, мобільний
 * інтернет). Байти програм і «дорога мережа» приходять від воркера; сервер рахує, зберігає і показує.
 */
@Injectable()
export class TrafficMacModule implements MacModule {
  readonly id = TRAFFIC_MODULE;
  readonly title = 'Трафік';
  readonly description = 'Скільки інтернету з’їли програми, по годинах, і ліміти на дорогих мережах (хотспот, мобільний інтернет).';
  readonly icon = { symbol: 'arrow.up.arrow.down', tone: 'green' } as const;
  readonly permissions: MacModule['permissions'] = [];
  readonly settings = TRAFFIC_SETTINGS;

  constructor(
    private readonly _traffic: TrafficService,
    private readonly _limits: TrafficLimitsService,
    private readonly _networks: NetworksService,
  ) {}

  pages(ctx: ModuleContext): UiPage[] {
    const networks = this._networks.list().map((network) => buildTrafficNetworkPage(this._networks, network));
    // Сторінка програми — шаблон з параметром роуту: від звітів лічильника не залежить, збирається раз.
    return [buildTrafficPage(ctx, this._traffic), buildTrafficAppPage(), buildTrafficLimitsPage(ctx, this._limits.list()), buildTrafficNetworksPage(), ...networks];
  }

  live(ctx: ModuleContext): Record<string, LiveValue> {
    return {
      ...this._trafficLive(ctx),
      ...trafficNetworksLive(this._networks),
    };
  }

  dicts(): Partial<AppDicts> {
    const own = trafficNetworkDicts();
    return { ...own, options: { ...own.options, ...this._appLimitOptions() } };
  }

  /** `traffic.appLimit.<key>`: варіанти ліміту сторінки програми — спільні і свій розмір, якщо його немає серед них. */
  private _appLimitOptions(): AppDicts['options'] {
    const limits = new Map(this._limits.list().map((limit) => [limit.app, String(limit.limitMb)]));
    const options: AppDicts['options'] = {};
    for (const app of this._traffic.apps()) {
      const value = limits.get(app.name);
      const own = value !== undefined && !TRAFFIC_LIMIT_OPTIONS.some((option) => option.value === value) ? [{ value, label: `${value} МБ / день` }] : [];
      options[trafficAppLimitDict(trafficAppKey(app.name))] = [...TRAFFIC_LIMIT_OPTIONS, ...own];
    }
    return options;
  }

  private _trafficLive(ctx: ModuleContext): Record<string, LiveValue> {
    const network = this._network(ctx);
    return trafficLive({
      network,
      economy: this._economy(ctx, network),
      costlyLimit: ctx.setting<string>(TRAFFIC_COSTLY_LIMIT_KEY),
      counting: this._traffic.reportedAt !== null,
      days: this._traffic.days(),
      apps: this._traffic.apps(),
      yesterdayApps: this._traffic.apps(new Date(Date.now() - 86_400_000)),
      limits: this._limits.list(),
      filter: this._filter(ctx),
      appStats: (name) => this._traffic.appStats(name),
    });
  }

  /** Фільтр «Програми сьогодні»: `apps.count` (усі — null) і `apps.min` у МБ. */
  private _filter(ctx: ModuleContext): { count: number | null; minBytes: number } {
    const count = ctx.setting<string>(TRAFFIC_APPS_COUNT_KEY);
    const min = Number(ctx.setting<string>(TRAFFIC_APPS_MIN_KEY));
    return { count: count === TRAFFIC_APPS_ALL ? null : Number(count) || null, minBytes: Number.isFinite(min) ? min * MB : 0 };
  }

  get liveChanged$(): Observable<void> {
    return merge(this._traffic.changed$, this._limits.changed$, this._networks.currentChanged$);
  }

  /** /status → `traffic`: сьогоднішні байти й чи мережа дорога. Без звітів лічильника — нічого. */
  status(ctx: ModuleContext): StatusFields | null {
    if (this._traffic.reportedAt === null) return null;
    const { today } = this._traffic.days();
    const network = this._network(ctx);
    return { in: formatTrafficBytes(today.in), out: formatTrafficBytes(today.out), costly: network.costly, economy: this._economy(ctx, network) };
  }

  private _network(ctx: ModuleContext): TrafficNetwork {
    const current = this._networks.current;
    const kind = current?.kind ? NETWORK_KIND_LABEL[current.kind].toLowerCase() : null;
    const name = current ? this._networks.titleOf(current) : (ctx.mac?.ssid ?? null);
    const cost = current ? this._networks.costOf(current) : null;
    return { name: kind && name ? `${name} · ${kind}` : name, cost, costly: this._traffic.costly };
  }

  private _economy(ctx: ModuleContext, network: TrafficNetwork): boolean {
    return trafficEconomyActive(ctx.setting<boolean>(TRAFFIC_ECONOMY_KEY), ctx.setting<TrafficEconomyWhen>(TRAFFIC_ECONOMY_WHEN_KEY), network.costly);
  }
}
