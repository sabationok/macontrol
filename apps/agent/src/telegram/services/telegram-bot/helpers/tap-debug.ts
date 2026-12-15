import type { Context, Telegraf } from 'telegraf';
import type { DebugRecorderService } from '../../../../debug';
import { pairCommandCode } from '../../telegram-pair/helpers/pair-command-code';

// Код може повторитись у цитаті, пересланому чи відредагованому повідомленні.
function containsPairText(value: unknown): boolean {
  if (typeof value === 'string') return pairCommandCode(value) !== undefined || /(?:^|\D)\d{6}(?:$|\D)/.test(value);
  return value !== null && typeof value === 'object' && Object.values(value).some(containsPairText);
}

/** Пакети polling можуть містити коди; окремі апдейти пише middleware. */
const SKIPPED_METHODS = new Set(['getUpdates']);

/**
 * Debug на адаптері Telegram (не в обробниках): апдейт, що прийшов, і кожен виклик Bot API — запит, відповідь
 * чи помилка з часом. Пише лише поки діє сесія для `bot`; без неї — одна перевірка.
 */
export function tapTelegramDebug(bot: Telegraf, debug: DebugRecorderService, isPairMessage: (ctx: Context) => boolean): void {
  bot.use(async (ctx, next) => {
    if (debug.isOn('bot')) {
      debug.record({ client: 'bot', channel: 'bot', direction: 'in', kind: 'message', name: ctx.updateType, correlationId: String(ctx.update.update_id), payload: ctx.update, omitPayload: isPairMessage(ctx) || containsPairText(ctx.update) });
    }
    return next();
  });
  const telegram = bot.telegram;
  const callApi = telegram.callApi.bind(telegram);
  telegram.callApi = (async (method: string, payload: unknown, options?: unknown) => {
    if (SKIPPED_METHODS.has(method) || !debug.isOn('bot')) return callApi(method as never, payload as never, options as never);
    const startedAt = Date.now();
    const base = { client: 'bot', channel: 'bot', name: method } as const;
    debug.record({ ...base, direction: 'out', kind: 'request', payload, omitPayload: containsPairText(payload) });
    try {
      const result = await callApi(method as never, payload as never, options as never);
      debug.record({ ...base, direction: 'in', kind: 'response', status: 200, durationMs: Date.now() - startedAt, payload: result, omitPayload: containsPairText(result) });
      return result;
    } catch (error) {
      const { code, description } = error as { code?: number; description?: string };
      const detail = description ?? String(error);
      debug.record({ ...base, direction: 'in', kind: 'error', status: typeof code === 'number' ? code : null, durationMs: Date.now() - startedAt, payload: { description: detail }, omitPayload: containsPairText(detail) });
      throw error;
    }
  }) as typeof telegram.callApi;
}
