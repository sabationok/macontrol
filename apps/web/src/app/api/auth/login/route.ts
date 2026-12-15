// TODO(cleanup): тимчасовий вхід Vercel-збірки, поки в неї немає ключа до Envify і справжньої авторизації (Nest auth).
import { publicRoute, HttpException } from '@/server/api';
import { NextResponse } from 'next/server';
import { checkPassword, isPasswordSet, issueSession, SESSION_COOKIE, SESSION_HOURS } from '@/server/web-login.vercel';

export const dynamic = 'force-dynamic';

/** Затримка після невдалої спроби: лічильника спроб немає (Upstash тут лише на читання), тож перебір хоч сповільнюємо. */
const FAIL_DELAY_MS = 800;

/** `POST /api/auth/login` `{ password }` → кука сесії на `SESSION_HOURS`. */
export const POST = publicRoute().handle(async ({ req: request }) => {
  if (!isPasswordSet()) {
    throw new HttpException(503, 'PASSWORD_NOT_SET', 'DASHBOARD_PASSWORD не задано');
  }
  const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
  if (typeof body?.password !== 'string' || !(await checkPassword(body.password))) {
    await new Promise((resolve) => setTimeout(resolve, FAIL_DELAY_MS));
    throw new HttpException(401, 'INVALID_PASSWORD', 'Неправильний пароль');
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, await issueSession(), {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_HOURS * 3600,
  });
  return response;
});
