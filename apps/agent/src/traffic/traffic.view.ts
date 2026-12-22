import { Injectable } from '@nestjs/common';
import type { SettingValue, UiDataQuery, UiPage } from '@macontrol/contracts';
import { merge, type Observable } from 'rxjs';
import { UiModuleView } from '../modules/declarations';
import { settingNumber } from '../modules/helpers/setting-codec';
import type { ModuleContext, ModuleDictionaries, StatusFields } from '../modules/types/module-manifest';
import { SettingsService } from '../settings/settings.service';
import { MB, TRAFFIC_DATA, TRAFFIC_LIMIT_OPTIONS, TRAFFIC_MODULE, trafficAppKey, trafficAppLimitDict } from './constants/traffic';
import { NETWORK_KIND_LABEL } from './constants/networks';
import {
  TRAFFIC_APPS_COUNT_KEY,
  TRAFFIC_APPS_MIN_KEY,
  TRAFFIC_COSTLY_LIMIT_KEY,
  TRAFFIC_ECONOMY_KEY,
  TRAFFIC_ECONOMY_WHEN_KEY,
  TRAFFIC_SETTINGS,
  type TrafficEconomyWhen,
} from './constants/traffic-settings';
import { formatTrafficBytes } from './helpers/format-traffic-bytes';
import { trafficAppParts, trafficLimitParts, trafficOverviewParts, trafficPart } from './helpers/traffic-data';
import { trafficEconomyActive } from './helpers/traffic-economy';
import { trafficNetworkDicts } from './helpers/traffic-network-dicts';
import { trafficNetworkLists, trafficNetworksView } from './helpers/traffic-networks-view';
import { trafficRaw, trafficView } from './helpers/traffic-view';
import { buildTrafficAppPage } from './pages/traffic-app-page';
import { buildTrafficLimitsPage } from './pages/traffic-limits-page';
import { buildTrafficNetworkPage } from './pages/traffic-network-page';
import { buildTrafficNetworksPage } from './pages/traffic-networks-page';
import { buildTrafficPage } from './pages/traffic-page';
import { NetworksService } from './services/networks.service';
import { TrafficLimitsService } from './services/traffic-limits.service';
import { TrafficService } from './services/traffic.service';
import { TrafficDataSource, TrafficStatus, TrafficUiModule } from './traffic.decorators';
import type { TrafficNetwork } from './types/traffic-report.types';

/**
 * Модуль «Трафік»: скільки з'їли програми за день, по годинах, і ліміти на дорогих мережах (хотспот, мобільний
 * інтернет). Байти програм і «дорога мережа» приходять від воркера; сервер рахує, зберігає і показує.
 */
@TrafficUiModule({
  title: 'Трафік',
  description: 'Скільки інтернету з’їли програми, по годинах, і ліміти на дорогих мережах (хотспот, мобільний інтернет).',
  icon: { symbol: 'arrow.up.arrow.down', tone: 'green' },
})
@Injectable()
export class TrafficView extends UiModuleView {
  override readonly liveChanged$: Observable<void>;

  constructor(
    private readonly _traffic: TrafficService,
    private readonly _limits: TrafficLimitsService,
    private readonly _networks: NetworksService,
    private readonly _settings: SettingsService,
  ) {
    super();
    this.liveChanged$ = merge(this._traffic.changed$, this._limits.changed$, this._networks.currentChanged$);
  }

  override pages(ctx: ModuleContext): UiPage[] {
    const networks = this._networks.list().map((network) => buildTrafficNetworkPage(this._networks, network));
    // Сторінка програми — шаблон з параметром роуту: від звітів лічильника не залежить, збирається раз.
    return [buildTrafficPage(ctx, this._traffic), buildTrafficAppPage(), buildTrafficLimitsPage(ctx, this._limits.list()), buildTrafficNetworksPage(), ...networks];
  }

  /** `traffic.live`: прапорці, від яких залежить, що показує сторінка. */
  override live(ctx: ModuleContext): Record<string, unknown> {
    return trafficRaw({ counting: this._traffic.reportedAt !== null, costlyLimit: settingNumber(ctx.setting<number | 'unlimited'>(TRAFFIC_COSTLY_LIMIT_KEY)) });
  }

  /** `traffic.view`: мережа зараз, назви й ліміти програм і значення мереж; цифр тут немає. */
  override view(ctx: ModuleContext): Record<string, unknown> {
    return { ...this._trafficView(ctx), ...trafficNetworksView(this._networks) };
  }

  /** Цифри, списки й графіки не стейт: сторінки просять їх за запитом (`GET api/ui/data/traffic.<name>`). */
  @TrafficDataSource(TRAFFIC_DATA.overview)
  overview(query: UiDataQuery) {
    return trafficPart(trafficOverviewParts({ days: this._traffic.days(), apps: this._traffic.apps(), costlyLimit: settingNumber(this._setting(TRAFFIC_COSTLY_LIMIT_KEY)), filter: this._filter() }), query);
  }

  @TrafficDataSource(TRAFFIC_DATA.app)
  app(query: UiDataQuery) {
    return trafficPart(trafficAppParts({ apps: this._traffic.apps(), yesterdayApps: this._traffic.apps(new Date(Date.now() - 86_400_000)), stats: (name) => this._traffic.appStats(name) }, query), query);
  }

  @TrafficDataSource(TRAFFIC_DATA.limits)
  limits(query: UiDataQuery) {
    return trafficPart(trafficLimitParts(this._limits.list(), this._traffic.apps(), query), query);
  }

  @TrafficDataSource(TRAFFIC_DATA.networks)
  networks(query: UiDataQuery) {
    return trafficPart(trafficNetworkLists(this._networks), query);
  }

  override dicts(): ModuleDictionaries {
    const own = trafficNetworkDicts();
    return { ...own, options: { ...own.options, ...this._appLimitOptions() } };
  }

  /** `traffic.appLimit.<key>`: варіанти ліміту сторінки програми — спільні і свій розмір, якщо його немає серед них. */
  private _appLimitOptions(): NonNullable<ModuleDictionaries['options']> {
    const limits = new Map(this._limits.list().map((limit) => [limit.app, String(limit.limitMb)]));
    const options: NonNullable<ModuleDictionaries['options']> = {};
    for (const app of this._traffic.apps()) {
      const value = limits.get(app.name);
      const own = value !== undefined && !TRAFFIC_LIMIT_OPTIONS.some((option) => option.value === value) ? [{ value, label: `${value} МБ / день` }] : [];
      options[trafficAppLimitDict(trafficAppKey(app.name))] = [...TRAFFIC_LIMIT_OPTIONS, ...own];
    }
    return options;
  }

  private _trafficView(ctx: ModuleContext): Record<string, unknown> {
    const network = this._network(ctx);
    return trafficView({
      network,
      economy: this._economy(ctx, network),
      costlyLimit: settingNumber(ctx.setting<number | 'unlimited'>(TRAFFIC_COSTLY_LIMIT_KEY)),
      counting: this._traffic.reportedAt !== null,
      apps: this._traffic.apps(),
      limits: this._limits.list(),
    });
  }

  /** Налаштування модуля: збережене або типове (дані джерел рахуються без `ctx`). */
  private _setting(key: string): SettingValue | undefined {
    const stored = this._settings.get(TRAFFIC_MODULE, key);
    return stored !== undefined ? stored : TRAFFIC_SETTINGS.find((setting) => setting.key === key)?.default;
  }

  /** Фільтр «Програми сьогодні»: `apps.count` (`all` — усі, у фільтрі null) і `apps.min` у МБ. */
  private _filter(): { count: number | null; minBytes: number } {
    const count = settingNumber(this._setting(TRAFFIC_APPS_COUNT_KEY));
    const min = Number(this._setting(TRAFFIC_APPS_MIN_KEY));
    return { count: count !== null && count > 0 ? count : null, minBytes: Number.isFinite(min) ? min * MB : 0 };
  }

  /** /status → `traffic`: сьогоднішні байти й чи мережа дорога. Без звітів лічильника — нічого. */
  // TODO(cleanup): the status sits on the view, it needs the settings context and three services at once.
  @TrafficStatus()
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
