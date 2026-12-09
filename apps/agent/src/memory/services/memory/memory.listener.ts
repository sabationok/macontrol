import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Subscription } from 'rxjs';
import { ModulesService } from '../../../modules/modules.service';
import { MemoryService } from './memory.service';

/** Новий набір програм у «Найбільше їдять» → сторінка «Памʼять» перебудовується (вузол із кнопкою на програму). */
@Injectable()
export class MemoryListener implements OnModuleInit, OnModuleDestroy {
  private _subscription: Subscription | null = null;

  constructor(
    private readonly _memory: MemoryService,
    private readonly _modules: ModulesService,
  ) {}

  onModuleInit() {
    this._subscription = this._memory.structureChanged$.subscribe(() => this._modules.dataChanged$.next());
  }

  onModuleDestroy() {
    this._subscription?.unsubscribe();
  }
}
