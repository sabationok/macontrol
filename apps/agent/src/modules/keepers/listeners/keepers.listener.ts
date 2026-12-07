import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { merge, Subscription } from 'rxjs';
import { ModulesService } from '../../modules.service';
import { KEEPERS_EXPIRY_TICK_MS, KEEPERS_MODULE } from '../constants/keepers';
import { keepersPolicy } from '../helpers/keepers-policy';
import { KeepersService } from '../keepers.service';
import { KeeperRequestsService } from '../services/keeper-requests.service';
import { KeeperRulesService } from '../services/keeper-rules.service';
import { KeepersCountedService } from '../services/keepers-counted.service';

/**
 * Keepers у роботі: правила, запити і список утримань macOS міняють структуру сторінок «Програми» й «Правила»;
 * новий процес, що сам блокує сон, при «Сам блокує сон: Питати» стає запитом; дозволені утримання з вийшлим часом
 * кінчаються.
 */
@Injectable()
export class KeepersListener implements OnModuleInit, OnModuleDestroy {
  private readonly _subscription = new Subscription();
  private _timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly _modules: ModulesService,
    private readonly _keepers: KeepersService,
    private readonly _counted: KeepersCountedService,
    private readonly _rules: KeeperRulesService,
    private readonly _requests: KeeperRequestsService,
  ) {}

  onModuleInit() {
    this._subscription.add(this._keepers.changed$.subscribe(() => this._askNew()));
    this._subscription.add(merge(this._keepers.changed$, this._rules.changed$, this._requests.changed$).subscribe(() => this._modules.treeChanged$.next()));
    this._timer = setInterval(() => this._requests.expire(), KEEPERS_EXPIRY_TICK_MS);
    this._timer.unref();
  }

  onModuleDestroy() {
    this._subscription.unsubscribe();
    if (this._timer) clearInterval(this._timer);
  }

  /** Новий сторонній процес без правила при «Питати» — запит власнику (одна програма — один запит, що чекає). */
  private _askNew() {
    const policy = keepersPolicy(this._modules.context(KEEPERS_MODULE));
    if (policy.newAssertion !== 'ask') return;
    for (const keeper of this._counted.others()) {
      if (this._rules.find(keeper.process)) continue;
      this._requests.request({ app: keeper.process, title: keeper.process, reason: keeper.reason || null, via: 'macos', holdMinutes: null }, policy);
    }
  }
}
