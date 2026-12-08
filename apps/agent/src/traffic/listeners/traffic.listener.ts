import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Subscription } from 'rxjs';
import { MacWorkerService } from '../../mac-worker/mac-worker.service';
import { ModulesService } from '../../modules/modules.service';
import { TrafficLimitsService } from '../services/traffic-limits.service';
import { TrafficService } from '../services/traffic.service';

/**
 * Звіти трафіку воркера → `TrafficService.ingest`; дорога мережа з його стану → `setCostly` (воркер до 0.6.0 її не
 * каже: лишається null). Зміни лімітів → нова структура сторінки «Ліміти». Звіти й мережа йдуть у живі значення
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
  ) {}

  onModuleInit() {
    this._subscription.add(this._limits.changed$.subscribe(() => this._modules.treeChanged$.next()));
    this._subscription.add(this._worker.traffic$.subscribe((report) => this._traffic.ingest(report)));
    this._subscription.add(this._worker.state$.subscribe((state) => this._traffic.setCostly(state?.networkCostly ?? null)));
  }

  onModuleDestroy() {
    this._subscription.unsubscribe();
  }
}
