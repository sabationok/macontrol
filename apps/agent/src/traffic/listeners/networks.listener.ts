import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Subscription } from 'rxjs';
import { MacWorkerService } from '../../mac-worker/mac-worker.service';
import { NetworksService } from '../services/networks.service';

/** Стан воркера → де Mac зараз. Воркер до 0.10.0 MAC роутера не шле: мережі тоді немає, лишається думка macOS. */
@Injectable()
export class NetworksListener implements OnModuleInit, OnModuleDestroy {
  private readonly _logger = new Logger(NetworksListener.name);
  private _subscription?: Subscription;
  private _lastMac: string | null | undefined;

  constructor(
    private readonly _networks: NetworksService,
    private readonly _worker: MacWorkerService,
  ) {}

  onModuleInit() {
    this._subscription = this._worker.state$.subscribe((state) => {
      const routerMac = state?.routerMac ?? null;
      if (routerMac !== this._lastMac) this._logger.log(`роутер: ${routerMac ? `${routerMac.slice(0, 8)}…` : 'немає'}`);
      this._lastMac = routerMac;
      try {
        this._networks.observe({ routerMac, ssid: state?.ssid ?? null, osCostly: state?.networkCostly ?? null });
      } catch (error) {
        this._logger.error(`мережа не записалась: ${(error as Error).message}`);
      }
    });
  }

  onModuleDestroy() {
    this._subscription?.unsubscribe();
  }
}
