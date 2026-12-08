// TODO(cutover): прибрати, коли стара аппка (`archive/mac-old`) зникне: нова довіру за назвою не шле і не читає.
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { merge, Subscription } from 'rxjs';
import { MacBridgeService } from '../../mac-bridge/services/mac-bridge.service';
import { NetworksService } from '../services/networks.service';

/**
 * Стара аппка знає довіру лише за назвою Wi-Fi. Її «додати / прибрати» діє на поточну мережу, коли назва збігається
 * (довіра однаково за роутером); у відповідь їй іде список назв Wi-Fi довірених мереж.
 */
@Injectable()
export class OldAppTrustListener implements OnModuleInit, OnModuleDestroy {
  private readonly _subscription = new Subscription();

  constructor(
    private readonly _bridge: MacBridgeService,
    private readonly _networks: NetworksService,
  ) {}

  onModuleInit() {
    this._subscription.add(
      this._bridge.trustedNetworks$.subscribe((request) => {
        const current = this._networks.current;
        if (!current || typeof request?.ssid !== 'string' || !current.ssids.includes(request.ssid)) return;
        this._networks.setTrusted(current.id, request.action === 'add');
      }),
    );
    this._subscription.add(merge(this._networks.changed$, this._networks.currentChanged$).subscribe(() => this._push()));
    this._push();
  }

  onModuleDestroy() {
    this._subscription.unsubscribe();
  }

  private _push() {
    this._bridge.sendTrustedNetworks(this._networks.trusted().flatMap((network) => network.ssids));
  }
}
