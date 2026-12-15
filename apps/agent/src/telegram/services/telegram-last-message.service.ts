import { Injectable } from '@nestjs/common';
import type { Telegraf } from 'telegraf';

interface ChatMessage {
  chat: { id: number };
  message_id: number;
  message_thread_id?: number;
}

/** Останній відомий id у чаті або топіку, навіть якщо відповіді Bot API прийшли не по порядку. */
@Injectable()
export class TelegramLastMessageService {
  private readonly _latest = new Map<string, number>();

  attach(bot: Telegraf): void {
    bot.use((ctx, next) => {
      const message = ctx.message ?? ctx.channelPost;
      if (message) this._record(message);
      return next();
    });

    const telegram = bot.telegram;
    const callApi = telegram.callApi.bind(telegram);
    telegram.callApi = async (method, payload, options) => {
      const result = await callApi(method, payload, options);
      if (method.startsWith('send')) {
        for (const value of Array.isArray(result) ? result : [result]) {
          const message = value as Partial<ChatMessage> | null;
          if (typeof message?.message_id === 'number' && typeof message.chat?.id === 'number') {
            this._record({
              chat: message.chat,
              message_id: message.message_id,
              message_thread_id: message.message_thread_id,
            });
          }
        }
      }
      return result;
    };
    // У polling Telegraf створює клієнт для кожного апдейту. Відповіді Context теж мають пройти через обгортку.
    Object.assign(bot.context, { telegram });
  }

  isOlder(message: ChatMessage): boolean {
    const latest = this._latest.get(this._key(message));
    return latest !== undefined && message.message_id < latest;
  }

  private _record(message: ChatMessage): void {
    const key = this._key(message);
    const latest = this._latest.get(key);
    if (latest === undefined || message.message_id > latest) this._latest.set(key, message.message_id);
  }

  private _key(message: ChatMessage): string {
    return `${message.chat.id}:${message.message_thread_id ?? 0}`;
  }
}
