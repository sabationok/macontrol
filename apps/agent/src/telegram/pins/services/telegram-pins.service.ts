import { Injectable, Logger } from '@nestjs/common';
import { TelegramError } from 'telegraf';
import { TelegramClientService } from '../../groups/telegram-client.service';
import { toChatId } from '../../groups/helpers/to-chat-id';
import type { PutTelegramPinDto } from '../dto/put-telegram-pin.dto';
import { TelegramPinsRepository } from '../repositories/telegram-pins.repository';

/** Чим скінчилося `put`: бот не запущений, текст той самий, відредаговано, надіслано й закріплено заново. */
export type TelegramPinResult = 'stopped' | 'unchanged' | 'edited' | 'sent';

/**
 * Закріплені повідомлення бота в чаті власника: одне на вид. Зміст дає власник виду (модуль), тут лише механіка:
 * той самий текст без переданої клавіатури — нічого; інакше `editMessageText`; повідомлення немає або редагування не вдалося — нове, закріплене
 * без звуку, старе відкріплюється. Id повідомлення і текст — у SQLite, тож рестарт сервера не плодить нових.
 */
@Injectable()
export class TelegramPinsService {
  private readonly _logger = new Logger(TelegramPinsService.name);
  /** Один `put` на вид за раз: два одночасні інакше надіслали б два повідомлення. */
  private readonly _queues = new Map<string, Promise<unknown>>();

  constructor(
    private readonly _client: TelegramClientService,
    private readonly _pins: TelegramPinsRepository,
  ) {}

  put(dto: PutTelegramPinDto): Promise<TelegramPinResult> {
    const previous = this._queues.get(dto.kind) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(() => this._put(dto));
    this._queues.set(dto.kind, next);
    return next;
  }

  private async _put(dto: PutTelegramPinDto): Promise<TelegramPinResult> {
    const chatId = this._client.ownerId;
    if (!chatId) return 'stopped';
    const existing = this._pins.findOne({ kind: dto.kind });
    const sameChat = existing?.chatId === chatId;
    if (existing && sameChat && !dto.resend) {
      if (existing.text === dto.html && !dto.keyboard) return 'unchanged';
      try {
        await this._client.call((api) =>
          api.editMessageText(toChatId(chatId), existing.messageId, undefined, dto.html, {
            parse_mode: 'HTML',
            link_preview_options: { is_disabled: true },
            ...(dto.keyboard ? { reply_markup: dto.keyboard } : {}),
          }),
        );
        this._pins.update({ id: existing.id }, { text: dto.html });
        return 'edited';
      } catch (error) {
        if (error instanceof TelegramError && error.description.includes('message is not modified')) {
          this._pins.update({ id: existing.id }, { text: dto.html });
          return 'unchanged';
        }
        this._logger.warn(`Закріплене «${dto.kind}» не відредаговано, надсилаю нове: ${(error as Error).message}`);
      }
    }
    const message = await this._client.call((api) =>
      api.sendMessage(toChatId(chatId), dto.html, {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        disable_notification: true,
        ...(dto.keyboard?.inline_keyboard.length ? { reply_markup: dto.keyboard } : {}),
      }),
    );
    let pinnedAt: string | null = null;
    try {
      await this._client.call((api) => api.pinChatMessage(toChatId(chatId), message.message_id, { disable_notification: true }));
      pinnedAt = new Date().toISOString();
    } catch (error) {
      this._logger.warn(`Повідомлення «${dto.kind}» не закріплено: ${(error as Error).message}`);
    }
    if (existing && sameChat && existing.messageId !== message.message_id) {
      // Старе лишається в історії, але не закріпленим: закріплене завжди одне й актуальне.
      await this._client.call((api) => api.unpinChatMessage(toChatId(chatId), existing.messageId)).catch(() => undefined);
    }
    const row = { chatId, messageId: message.message_id, text: dto.html, pinnedAt };
    if (existing) this._pins.update({ id: existing.id }, row);
    else this._pins.create({ kind: dto.kind, ...row });
    return 'sent';
  }
}
