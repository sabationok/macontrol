import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { filter, Subject, take, takeUntil, timer } from 'rxjs';
import type { Context } from 'telegraf';
import { describeUserAgent, LinkedProfilesService, PairingConfirmAdapter, PairingService, type PairingConfirmAdapterManifest } from '../../../devices';
import type { PairingConfirmation } from '@macontrol/contracts';
import { TelegramClientService } from '../../groups';
import { telegramClaimant } from '../../helpers/telegram-claimant';
import { pairCommandCode } from './helpers/pair-command-code';

const WAIT_MS = 2 * 60 * 1000;
const ATTEMPT_WINDOW_MS = 10 * 60 * 1000;
const ATTEMPT_LIMIT = 5;

@Injectable()
@PairingConfirmAdapter()
export class TelegramPairService implements PairingConfirmAdapterManifest, OnModuleDestroy {
  readonly adapter = 'telegram' as const;
  private readonly _waiting = new Map<number, number>();
  private readonly _attempts = new Map<number, number[]>();
  private readonly _destroyed = new Subject<void>();
  private _sweepAt = 0;

  constructor(
    private readonly _profiles: LinkedProfilesService,
    private readonly _pairing: PairingService,
    private readonly _client: TelegramClientService,
  ) {}

  onModuleDestroy(): void {
    this._destroyed.next();
    this._destroyed.complete();
  }

  isPairMessage(chatId: number, text: string): boolean {
    return pairCommandCode(text) !== undefined || (this._waiting.get(chatId) ?? 0) > Date.now();
  }

  async handle(ctx: Context, isOwner: boolean): Promise<void> {
    const { chat, from, message } = ctx;
    if (chat?.type !== 'private' || !from || !message || !('text' in message)) return;
    const code = pairCommandCode(message.text);
    const now = Date.now();
    this._sweep(now);
    const waiting = (this._waiting.get(chat.id) ?? 0) > now;
    if (code === undefined && !waiting) return;
    this._waiting.delete(chat.id);

    const claimant = telegramClaimant(from);
    this._profiles.touch(claimant);
    if (this._profiles.isBlocked('telegram', from.id)) {
      await ctx.reply('Доступ закрито');
      return;
    }
    if (code === null) {
      this._waiting.set(chat.id, now + WAIT_MS);
      await ctx.reply('Надішли код із екрана');
      return;
    }
    if (!isOwner && !this._allowAttempt(from.id, now)) {
      await ctx.reply('Забагато спроб, спробуй пізніше');
      return;
    }

    const submitted = code ?? message.text.trim();
    if (!/^\d{6}$/.test(submitted)) {
      await ctx.reply('Код — шість цифр із екрана');
      return;
    }
    const result = this._pairing.claim({ code: submitted, claimant, isOwner });
    switch (result.status) {
      case 'notFound':
        await ctx.reply('Код не знайдено або застарів');
        break;
      case 'approved':
        await ctx.reply(`Пристрій увійшов: ${describeUserAgent(result.userAgent)}`);
        break;
      case 'claimed': {
        const reply = Promise.resolve().then(() => ctx.reply('Чекає підтвердження на Mac'));
        this._pairing.events$.pipe(
          filter((event) => (event.type === 'approved' || event.type === 'denied') && event.requestId === result.requestId),
          take(1),
          takeUntil(timer(WAIT_MS)),
          takeUntil(this._destroyed),
        ).subscribe((event) => {
          const text = event.type === 'approved' ? 'Mac дозволив вхід (лише перегляд)' : 'Mac відхилив вхід';
          // Повідомлення могли видалити, поки Mac відповідав.
          void reply.then((sent) => ctx.telegram.editMessageText(chat.id, sent.message_id, undefined, text)).catch(() => undefined);
        });
        await reply;
        break;
      }
    }
  }

  confirmation(code?: string): Omit<PairingConfirmation, 'adapter'> | null {
    const username = this._client.username;
    if (!username) return null;
    const hint = code ? `Надішли боту /pair ${code}.` : 'Надішли код боту командою /pair.';
    return {
      title: 'Telegram',
      hint,
      ...(code ? { link: `https://t.me/${username}?start=pair-${code}` } : {}),
      // Відмову «Більше не показувати» зберігає сам клієнт (instance `notice.pair.telegram`), сервер її не знає.
      notice: {
        id: 'pair.telegram',
        title: 'Вхід через Telegram',
        text: code ? 'Надішли боту цю команду.' : hint,
        policy: 'untilDismissed',
        dontAskAgain: { label: 'Більше не показувати' },
        ...(code ? { copy: { value: `/pair ${code}` } } : {}),
      },
    };
  }

  private _allowAttempt(telegramId: number, now: number): boolean {
    const recent = (this._attempts.get(telegramId) ?? []).filter((at) => now - at < ATTEMPT_WINDOW_MS);
    if (recent.length >= ATTEMPT_LIMIT) return false;
    this._attempts.set(telegramId, [...recent, now]);
    return true;
  }

  private _sweep(now: number): void {
    if (now < this._sweepAt) return;
    this._sweepAt = now + WAIT_MS;
    for (const [chatId, expiresAt] of this._waiting) {
      if (now >= expiresAt) this._waiting.delete(chatId);
    }
    for (const [telegramId, attempts] of this._attempts) {
      if (now - (attempts.at(-1) ?? 0) >= ATTEMPT_WINDOW_MS) this._attempts.delete(telegramId);
    }
  }
}
