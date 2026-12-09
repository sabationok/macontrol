import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { filter, merge, Subscription } from 'rxjs';
import { PairingService } from '../../../devices/services/pairing.service';
import { AppSecretsService } from '../../../secrets';
import { WebhooksService } from '../../../webhooks';
import { MacBridgeService } from '../../../mac-bridge/services/mac-bridge.service';
import { ModulesService } from '../../../modules/modules.service';
import { isRemoteChange } from '../../../modules/bot/constants/remote-access';
import { RelayHostService } from './relay-host.service';

/** Перемикач relay або вибір «Віддалений доступ» → host підключається або відпускає кімнату; нові секрети чи вебхук relay → перечитати й перепідключитись; новий стан Mac чи налаштування → `rev` індексу й сторінок viewer-ам; відкликали пристрій → вигнати його сесії. */
@Injectable()
export class RelayHostListener implements OnModuleInit, OnModuleDestroy {
  private readonly _subscriptions: Subscription[] = [];

  constructor(
    private readonly _bridge: MacBridgeService,
    private readonly _modules: ModulesService,
    private readonly _relay: RelayHostService,
    private readonly _secrets: AppSecretsService,
    private readonly _webhooks: WebhooksService,
    private readonly _pairing: PairingService,
  ) {}

  onModuleInit() {
    this._subscriptions.push(
      this._modules.settingChanged$
        .pipe(
          filter(
            (change) =>
              (change.module === 'relay' && change.key === 'enabled') ||
              isRemoteChange(change, 'webhooxy'),
          ),
        )
        .subscribe(() => this._relay.syncEnabled()),
      this._modules.settingChanged$
        .pipe(filter((change) => change.module === 'relay' && change.key.startsWith('limits.')))
        .subscribe(() => void this._relay.applyLimits()),
      merge(this._secrets.changed$, this._webhooks.changed$).subscribe(() => this._relay.reloadEnv()),
      // Layout збирається раз: `rev`-и міняються лише з порядком меню.
      this._modules.layoutChanged$.subscribe(() => void this._relay.broadcastRevs()),
      // Список пристроїв змінився (зокрема відкликання): живі сесії відкликаних — геть.
      this._pairing.changed$.subscribe(() => void this._relay.kickRevokedDevices().catch(() => undefined)),
    );
  }

  onModuleDestroy() {
    this._subscriptions.forEach((subscription) => subscription.unsubscribe());
  }
}
