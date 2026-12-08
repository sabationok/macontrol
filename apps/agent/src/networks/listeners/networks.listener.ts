import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Subscription } from 'rxjs';
import { MacWorkerService } from '../../mac-worker/mac-worker.service';
import { NetworksService } from '../services/networks.service';

/** Стан воркера → де Mac зараз. Воркер до 0.10.0 MAC роутера не шле: мережі тоді немає, лишається думка macOS. */
@Injectable()
export class NetworksListener implements OnModuleInit, OnModuleDestroy {
  private _subscription?: Subscription;

  constructor(
    private readonly _networks: NetworksService,
    private readonly _worker: MacWorkerService,
  ) {}

  onModuleInit() {
    this._subscription = this._worker.state$.subscribe((state) =>
      this._networks.observe({ routerMac: state?.routerMac ?? null, ssid: state?.ssid ?? null, osCostly: state?.networkCostly ?? null }),
    );
  }

  onModuleDestroy() {
    this._subscription?.unsubscribe();
  }
}
