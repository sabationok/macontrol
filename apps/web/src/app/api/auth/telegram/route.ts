// TODO(cleanup): тимчасовий вхід Vercel-збірки, поки в неї немає ключа до Envify і справжньої авторизації (Nest auth).
import { publicRoute, HttpException } from '@/server/api';
import { NextResponse } from 'next/server';
import { checkTelegramInitData } from '@/server/telegram-init-data.vercel';
import { isPasswordSet, issueSession, SESSION_COOKIE, SESSION_HOURS } from '@/server/web-login.vercel';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const FAIL_DELAY_MS = 800;
const MESSAGES = {
  NOT_CONFIGURED: 'Вхід через Telegram не налаштовано: потрібні TELEGRAM_BOT_ID і TELEGRAM_OWNER_ID.',
  INVALID: 'Дані Telegram не пройшли перевірку.',
  EXPIRED: 'Дані Telegram застаріли: відкрий Web UI з бота ще раз.',
  NOT_OWNER: 'Цей Telegram-акаунт не власника.',
} as const;

/**
 * `POST /api/auth/telegram` `{ initData }` — автоматичний вхід у Mini App (owner, 2026-12-10). Підписане Telegram
 * `initData` власника дає ту саму сесію, що й пароль (`issueSession`), лише на перегляд, як увесь Vercel dev.
 * Кука `SameSite=None`: Telegram Web і Desktop відкривають Mini App в iframe, там `lax` не дійшла б.
 * `initData` не зберігається і більше нікуди не шлеться.
 */
export const POST = publicRoute().handle(async ({ req: request }) => {
  if (!isPasswordSet()) throw new HttpException(503, 'PASSWORD_NOT_SET', 'DASHBOARD_PASSWORD не задано');
  const body = (await request.json().catch(() => null)) as { initData?: unknown } | null;
  const check = checkTelegramInitData(body?.initData);
  if (!check.ok) {
    if (check.reason !== 'NOT_CONFIGURED') await new Promise((resolve) => setTimeout(resolve, FAIL_DELAY_MS));
    throw new HttpException(check.reason === 'NOT_CONFIGURED' ? 503 : 401, `TELEGRAM_${check.reason}`, MESSAGES[check.reason]);
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, await issueSession(), { httpOnly: true, secure: true, sameSite: 'none', path: '/', maxAge: SESSION_HOURS * 3600 });
  return response;
});
