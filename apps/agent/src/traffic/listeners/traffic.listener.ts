import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { distinctUntilChanged, map, Subscription } from 'rxjs';
import { MacWorkerService } from '../../mac-worker/mac-worker.service';
import { ModulesService } from '../../modules/modules.service';
import { NetworksService } from '../services/networks.service';
import { TrafficLimitsService } from '../services/traffic-limits.service';
import { TrafficService } from '../services/traffic.service';

/**
 * Звіти трафіку воркера → `TrafficService.ingest`; дорога мережа — з реєстру мереж (`NetworksService.costly`: позначка
 * власника, вид, потім macOS). Зміни лімітів → нова структура сторінки «Ліміти». Звіти й мережа йдуть у живі значення
 * (`TrafficMacModule.liveChanged$`), сторінок не перебудовують.
 */
@Injectable()
export class TrafficListener implements OnModuleInit, OnModuleDestroy {
  private readonly _subscription = new Subscription();

  constructor(
    private readonly _modules: ModulesService,
    private readonly _limits: TrafficLimitsService,
    private readonly _traffic: TrafficService,
    private readonly _worker: MacWorkerService,
    private readonly _networks: NetworksService,
  ) {}

  onModuleInit() {
    this._subscription.add(this._limits.changed$.subscribe(() => {
        this._modules.dataChanged$.next();
        this._traffic.publishStale('limits', 'overview', 'app');
      }));
    this._subscription.add(this._worker.traffic$.subscribe((report) => this._traffic.ingest(report)));
    this._subscription.add(this._networks.currentChanged$.subscribe(() => this._traffic.setCostly(this._networks.costly)));
    // Нова мережа чи її позначки: сторінки «Мережі» міняють структуру.
    this._subscription.add(this._networks.changed$.subscribe(() => {
        this._modules.dataChanged$.next();
        this._traffic.publishStale('networks', 'overview');
      }));
    // Mac перейшов в іншу мережу: «зараз» на сторінці мережі.
    this._subscription.add(
      this._networks.currentChanged$
        .pipe(
          map(() => this._networks.current?.id ?? null),
          distinctUntilChanged(),
        )
        .subscribe(() => {
          this._modules.dataChanged$.next();
          this._traffic.publishStale('networks', 'overview');
        }),
    );
  }

  onModuleDestroy() {
    this._subscription.unsubscribe();
  }
}
