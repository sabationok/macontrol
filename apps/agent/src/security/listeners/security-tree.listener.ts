import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Subscription } from 'rxjs';
import { ModulesService } from '../../modules/modules.service';
import { SecurityPolicyService } from '../services/security-policy.service';

/** Політика змінилась → сторінки перебудовуються, і Mac отримує нову «Безпеку». */
@Injectable()
export class SecurityTreeListener implements OnModuleInit, OnModuleDestroy {
  private _subscription: Subscription | null = null;

  constructor(
    private readonly _policy: SecurityPolicyService,
    private readonly _modules: ModulesService,
  ) {}

  onModuleInit() {
    this._subscription = this._policy.changed$.subscribe(() => this._modules.dataChanged$.next());
  }

  onModuleDestroy() {
    this._subscription?.unsubscribe();
  }
}
