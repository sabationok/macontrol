import { ModuleEventsService } from '../../../common/events/module-events.service';
import { ModuleNotifyEvent } from '../../../common/events/module-notify.event';
import { toInline } from './helpers/build-menu-keyboard';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { filter, type Subscription } from 'rxjs';
import { GROUPS_MODULE, GROUPS_NOTIFICATION, GroupsService, GroupsSettingsService, pickDelivery } from '../../../groups';
import { MacBridgeService } from '../../../mac-bridge/services/mac-bridge.service';
import { TelegramGroupDeliveryService } from '../../groups/telegram-group-delivery.service';
import { formatEventMessage } from '../../helpers/format-event-message';
import { TelegramNoticeDedupeService, TelegramNotificationsService } from '../../notifications';
import { TelegramStateService } from '../../state/telegram-state.service';
import { TelegramBotService } from './telegram-bot.service';

/** Скільки сповіщень тримати, поки polling ще не піднявся (старт агента). */
const PENDING_LIMIT = 10;

/**
 * Сповіщення з реєстру → Telegram: перевіряє перемикач `events.<source>.<type>`, додає хост і шле: у приватний чат
 * власника, у топік джерела в прив'язаній групі або в обидва (`groups.delivery`, `pickDelivery`). Не дійшло в групу —
 * у приватний чат, якщо ввімкнено `groups.fallbackPrivate`, і подія `groups.deliveryFailed`. Джерело з `privateOnly`
 * (події самих «Груп») іде лише в приватний чат.
 * Поки бот не запущений, тримає кілька останніх, щоб «Агент запущено» не губилось на старті.
 */
@Injectable()
export class TelegramNotificationsListener implements OnModuleInit, OnModuleDestroy {
  private readonly _logger = new Logger(TelegramNotificationsListener.name);
  private readonly _subscriptions: Subscription[] = [];
  private _pending: ModuleNotifyEvent[] = [];
  /** Сповіщення джерел, чий топік ще не створено: в General не йдуть, чекають топіка. */
  private _awaitingTopic: ModuleNotifyEvent[] = [];

  private readonly _onModuleNotify = (notification: ModuleNotifyEvent) => {
    void this._accept(notification).catch((error: unknown) => this._logger.error(error));
  };

  constructor(
    private readonly _events: ModuleEventsService,
    private readonly _notifications: TelegramNotificationsService,
    private readonly _dedupe: TelegramNoticeDedupeService,
    private readonly _state: TelegramStateService,
    private readonly _bridge: MacBridgeService,
    private readonly _bot: TelegramBotService,
    private readonly _groups: GroupsService,
    private readonly _groupsSettings: GroupsSettingsService,
    private readonly _groupDelivery: TelegramGroupDeliveryService,
  ) {}

  onModuleInit() {
    this._subscriptions.push(
      this._events.notifications$.subscribe(this._onModuleNotify),
      this._state.state$.pipe(filter((state) => state.running)).subscribe(() => this._flush()),
      // Топік створено (або групу прив'язали): те, що чекало на нього, іде туди.
      this._groups.changed$.subscribe(() => this._flushAwaitingTopic()),
    );
  }

  onModuleDestroy() {
    this._subscriptions.forEach((subscription) => subscription.unsubscribe());
  }

  private async _accept(notification: ModuleNotifyEvent) {
    // Вимкнену подію не рахуємо за надіслану. Повтор у вікні dedupe відкидаємо.
    if (this._notifications.deliveryPreferences(notification.source, notification.type).places.length === 0) return;
    if (notification.dedupe && !this._dedupe.take(notification.dedupe)) return;
    await this._send(notification);
  }

  private async _send(notification: ModuleNotifyEvent) {
    const { places, privateOnly } = this._notifications.deliveryPreferences(notification.source, notification.type);
    if (places.length === 0) return;
    if (!this._state.state.running) {
      this._pending = [...this._pending, notification].slice(-PENDING_LIMIT);
      return;
    }
    const host = this._bridge.state$.value?.host ?? 'Mac';
    const fields = { event: `${notification.source}.${notification.type}`, ...notification.fields };
    const html = formatEventMessage(host, notification.text, fields, notification.body);
    const keyboard = notification.buttons && {
      inline_keyboard: notification.buttons.map((row) => row.map((button) => toInline(notification.source, '', button))),
    };
    const mode = privateOnly ? 'private' : this._groupsSettings.delivery();
    const canSend = (kind: 'private' | 'group') => places.includes(kind === 'private' ? 'chat' : 'topic');
    const sendPrivate = async () => {
      if (canSend('private')) await this._bot.notify(html, undefined, keyboard);
    };
    if (mode === 'private') return sendPrivate();
    // Топік джерела ще не створено: в General не шлемо. Приватний чат є серед адресатів (або дозволений запасний) —
    // йдемо туди, інакше чекаємо топіка.
    if (canSend('group') && this._groups.awaitingTopic(notification.source)) {
      if (!canSend('private') || (mode === 'group' && !this._groupsSettings.fallbackPrivate())) {
        this._awaitingTopic = [...this._awaitingTopic, notification].slice(-PENDING_LIMIT);
        return;
      }
      return sendPrivate();
    }
    const addressees = pickDelivery({
      mode,
      targets: this._groups.resolveTargets(notification.source),
    }).filter(({ kind }) => canSend(kind));
    await Promise.all(
      addressees.map(async (addressee) => {
        if (addressee.kind === 'private') return sendPrivate();
        const result = await this._groupDelivery.deliver({ target: addressee.target, source: notification.source, html, keyboard });
        if (result === 'sent') return;
        // Подія «не дійшло в групу» йде власнику особисто (джерело `groups` — `privateOnly`), тож сама сюди не повертається.
        this._events.notify(new ModuleNotifyEvent({
          source: GROUPS_MODULE,
          type: GROUPS_NOTIFICATION.deliveryFailed,
          title: '⚠️ Сповіщення не дійшло в групу',
          fields: { notification: `${notification.source}.${notification.type}`, reason: result === 'dropped' ? 'черга групи повна' : 'відправка не вдалась' },
        }));
        // Група не прийняла (немає топіка і створити не вдалося, забрали права, бот зупинено, Telegram просить чекати
        // надто довго, сповіщення застаріло в черзі або випало з повної): запасний приватний чат, якщо його не
        // вимкнули (`groups.fallbackPrivate`). Якщо приватний чат і так серед адресатів, другої копії не шлемо.
        if (!this._groupsSettings.fallbackPrivate()) return;
        if (!addressees.some((item) => item.kind === 'private')) await sendPrivate();
      }),
    );
  }

  private _flush() {
    const pending = this._pending;
    this._pending = [];
    pending.forEach((notification) => void this._send(notification));
  }

  private _flushAwaitingTopic() {
    if (this._awaitingTopic.length === 0) return;
    const waiting = this._awaitingTopic.filter((notification) => !this._groups.awaitingTopic(notification.source));
    this._awaitingTopic = this._awaitingTopic.filter((notification) => this._groups.awaitingTopic(notification.source));
    waiting.forEach((notification) => void this._send(notification));
  }
}
