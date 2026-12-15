import { TelegramError, type Context } from 'telegraf';
import type { InlineKeyboardMarkup } from 'telegraf/types';
import type { TelegramLastMessageService } from '../../telegram-last-message.service';

export async function showMenu(ctx: Context, lastMessage: TelegramLastMessageService, text: string, keyboard: InlineKeyboardMarkup) {
  const extra = { parse_mode: 'HTML' as const, reply_markup: keyboard };
  const message = ctx.callbackQuery?.message;
  if (!ctx.callbackQuery || (message && lastMessage.isOlder(message))) {
    await ctx.reply(text, extra);
    return;
  }
  try {
    await ctx.editMessageText(text, extra);
  } catch (error) {
    // Telegram відмовляє в редагуванні, якщо текст і клавіатура лишилися тими самими.
    if (error instanceof TelegramError && error.description.includes('message is not modified')) return;
    throw error;
  }
}
