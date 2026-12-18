import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Subscription } from 'rxjs';
import { ModulesService } from '../../modules/modules.service';
import { SecurityLevelService } from '../services/security-level.service';
import { SecurityPolicyService } from '../services/security-policy.service';

/** Політика змінилась → сторінки перебудовуються, і Mac отримує нову «Безпеку». */
@Injectable()
export class SecurityTreeListener implements OnModuleInit, OnModuleDestroy {
  private readonly _subscriptions: Subscription[] = [];

  constructor(
    private readonly _policy: SecurityPolicyService,
    private readonly _level: SecurityLevelService,
    private readonly _modules: ModulesService,
  ) {}

  onModuleInit() {
    const rebuild = () => this._modules.dataChanged$.next();
    this._subscriptions.push(this._policy.changed$.subscribe(rebuild), this._level.changed$.subscribe(rebuild));
  }

  onModuleDestroy() {
    this._subscriptions.forEach((subscription) => subscription.unsubscribe());
  }
}
