import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { debounceTime, startWith, type Subscription } from 'rxjs';
import { ModuleEventsService } from '../../common/events/module-events.service';
import { WebUiAddressesChangedEvent } from '../../common/events/webui-addresses-changed.event';
import { AGENT_CONFIG, type AgentConfig } from '../../config/agent-config';
import { webUiPinLinks } from '../helpers/web-ui-pin-links';
import { webUiPinText } from '../helpers/web-ui-pin-text';
import { WebUiAddressesService } from './web-ui-addresses.service';

/** Адреси часто міняються пачкою (Wi-Fi, потім Tailscale): одна подія на всю пачку. */
const DEBOUNCE_MS = 5_000;

/**
 * Адреси Web UI для закріпленого повідомлення (owner, 2026-12-10). Тут лише зміст: подія `webui.addresses.changed`
 * з готовим текстом. Закріплення, редагування і чи готовий бот — справа Telegram (`WebUiPinListener`).
 */
@Injectable()
export class WebUiPinService implements OnModuleInit, OnModuleDestroy {
  private _subscription: Subscription | null = null;

  constructor(
    private readonly _addresses: WebUiAddressesService,
    private readonly _events: ModuleEventsService,
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
  ) {}

  onModuleInit() {
    this._subscription = this._addresses.changed$.pipe(startWith(undefined), debounceTime(DEBOUNCE_MS)).subscribe(() => this.publish());
  }

  onModuleDestroy() {
    this._subscription?.unsubscribe();
  }

  /** `force` — нове повідомлення й закріпити (команда `/web`), навіть якщо старе на місці. */
  publish(force = false) {
    const addresses = this._addresses.list();
    const event = new WebUiAddressesChangedEvent({
      html: webUiPinText(addresses),
      links: webUiPinLinks(addresses),
      webUrl: this._config.webUrl || undefined,
      force,
    });
    this._events.publish(WebUiAddressesChangedEvent.type, event);
  }
}
