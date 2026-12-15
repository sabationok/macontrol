import type { InlineKeyboardMarkup } from 'telegraf/types';
import type { TelegramPinEntity } from '../entities/telegram-pin.entity';

/** Що має стояти закріпленим: вид і HTML-текст. Чат — власника бота. */
export class PutTelegramPinDto implements Pick<TelegramPinEntity, 'kind'> {
  kind!: string;
  html!: string;
  /** Кнопки під повідомленням (напр. «Відкрити» Mini App); порожня клавіатура прибирає кнопки. */
  keyboard?: InlineKeyboardMarkup;
  /** Надіслати нове й закріпити, навіть якщо старе ще є (команда `/web`). */
  resend?: boolean;
}
