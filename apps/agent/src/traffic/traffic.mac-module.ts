import { Injectable } from '@nestjs/common';
import type { LiveValue, UiPage } from '@macontrol/contracts';
import { merge, type Observable } from 'rxjs';
import type { MacModule, ModuleContext, StatusFields } from '../modules/types/mac-module';
import { TRAFFIC_MODULE } from './constants/traffic';
import { TRAFFIC_COSTLY_LIMIT_KEY, TRAFFIC_ECONOMY_KEY, TRAFFIC_ECONOMY_WHEN_KEY, TRAFFIC_SETTINGS, type TrafficEconomyWhen } from './constants/traffic-settings';
import { formatTrafficBytes } from './helpers/format-traffic-bytes';
import { trafficEconomyActive } from './helpers/traffic-economy';
import { trafficLive } from './helpers/traffic-live';
import { buildTrafficLimitsPage } from './pages/traffic-limits-page';
import { buildTrafficPage } from './pages/traffic-page';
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
  ) {}

  pages(ctx: ModuleContext): UiPage[] {
    return [buildTrafficPage(ctx, this._traffic), buildTrafficLimitsPage(ctx, this._limits.list())];
  }

  live(ctx: ModuleContext): Record<string, LiveValue> {
    const network = this._network(ctx);
    return trafficLive({
      network,
      economy: this._economy(ctx, network),
      costlyLimit: ctx.setting<string>(TRAFFIC_COSTLY_LIMIT_KEY),
      counting: this._traffic.reportedAt !== null,
      days: this._traffic.days(),
      apps: this._traffic.apps(),
      limits: this._limits.list(),
    });
  }

  get liveChanged$(): Observable<void> {
    return merge(this._traffic.changed$, this._limits.changed$);
  }

  /** /status → `traffic`: сьогоднішні байти й чи мережа дорога. Без звітів лічильника — нічого. */
  status(ctx: ModuleContext): StatusFields | null {
    if (this._traffic.reportedAt === null) return null;
    const { today } = this._traffic.days();
    const network = this._network(ctx);
    return { in: formatTrafficBytes(today.in), out: formatTrafficBytes(today.out), costly: network.costly, economy: this._economy(ctx, network) };
  }

  private _network(ctx: ModuleContext): TrafficNetwork {
    return { name: ctx.mac?.ssid ?? null, costly: this._traffic.costly };
  }

  private _economy(ctx: ModuleContext, network: TrafficNetwork): boolean {
    return trafficEconomyActive(ctx.setting<boolean>(TRAFFIC_ECONOMY_KEY), ctx.setting<TrafficEconomyWhen>(TRAFFIC_ECONOMY_WHEN_KEY), network.costly);
  }
}
