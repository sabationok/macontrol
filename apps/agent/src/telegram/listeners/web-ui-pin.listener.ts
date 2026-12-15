import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { filter, type Subscription } from 'rxjs';
import { ModuleEventsService } from '../../common/events/module-events.service';
import { WebUiAddressesChangedEvent } from '../../common/events/webui-addresses-changed.event';
import { buildWebUiPinKeyboard } from '../helpers/build-web-ui-pin-keyboard';
import { TelegramPinsService } from '../pins';
import { TelegramStateService } from '../state/telegram-state.service';

/** Вид закріпленого повідомлення з адресами. */
const PIN_KIND = 'webui.addresses';

/**
 * Закріплене в чаті повідомлення з адресами Web UI (owner, 2026-12-10). Зміст приходить подією від Web UI, тут лише
 * закріплення: Telegram сам вирішує, коли бот готовий. Остання подія тримається й іде знову, коли бот (пере)запустився.
 */
@Injectable()
export class WebUiPinListener implements OnModuleInit, OnModuleDestroy {
  private readonly _logger = new Logger(WebUiPinListener.name);
  private _subscription: Subscription | null = null;
  private _last: WebUiAddressesChangedEvent | null = null;

  constructor(
    private readonly _events: ModuleEventsService,
    private readonly _pins: TelegramPinsService,
    private readonly _state: TelegramStateService,
  ) {}

  onModuleInit() {
    this._subscription = this._events.on(WebUiAddressesChangedEvent).subscribe((event) => {
      this._last = event;
      if (this._state.state.running) void this._put(event);
    });
    this._subscription.add(
      this._state.state$.pipe(filter((state) => state.running)).subscribe(() => {
        if (this._last) void this._put({ ...this._last, force: false });
      }),
    );
  }

  onModuleDestroy() {
    this._subscription?.unsubscribe();
  }

  private async _put(event: WebUiAddressesChangedEvent) {
    try {
      const keyboard = buildWebUiPinKeyboard(event);
      await this._pins.put({ kind: PIN_KIND, html: event.html, keyboard, resend: event.force });
    } catch (error) {
      this._logger.warn(`Закріплене з адресами Web UI не оновлено: ${(error as Error).message}`);
    }
  }
}
