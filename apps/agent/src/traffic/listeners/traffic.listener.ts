import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Subscription } from 'rxjs';
import { ModulesService } from '../../modules/modules.service';
import { TrafficLimitsService } from '../services/traffic-limits.service';

/**
 * Зміни лімітів → нова структура сторінки «Ліміти». Звіти лічильника й мережа йдуть у живі значення
 * (`TrafficMacModule.liveChanged$`), сторінок не перебудовують.
 * TODO(worker): підписати `TrafficService.ingest` на звіт трафіку воркера і `setCostly` на дорогу мережу з його
 * стану, коли воркер почне їх слати (примітиви — у нотатці traffic-module).
 */
@Injectable()
export class TrafficListener implements OnModuleInit, OnModuleDestroy {
  private readonly _subscription = new Subscription();

  constructor(
    private readonly _modules: ModulesService,
    private readonly _limits: TrafficLimitsService,
  ) {}

  onModuleInit() {
    this._subscription.add(this._limits.changed$.subscribe(() => this._modules.treeChanged$.next()));
  }

  onModuleDestroy() {
    this._subscription.unsubscribe();
  }
}
