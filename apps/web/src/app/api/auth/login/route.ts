// TODO(cleanup): тимчасовий вхід Vercel-збірки, поки в неї немає ключа до Envify і справжньої авторизації (Nest auth).
import { NextResponse, type NextRequest } from 'next/server';
import { checkPassword, isPasswordSet, issueSession, SESSION_COOKIE, SESSION_HOURS } from '@/server/web-login.vercel';

export const dynamic = 'force-dynamic';

/** Затримка після невдалої спроби: лічильника спроб немає (Upstash тут лише на читання), тож перебір хоч сповільнюємо. */
const FAIL_DELAY_MS = 800;

/** `POST /api/auth/login` `{ password }` → кука сесії на `SESSION_HOURS`. Помилки — `{ code, message }`, як у агента. */
export async function POST(request: NextRequest) {
  if (!isPasswordSet()) {
    return NextResponse.json({ code: 'PASSWORD_NOT_SET', message: 'DASHBOARD_PASSWORD не задано' }, { status: 503 });
  }
  const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
  if (typeof body?.password !== 'string' || !(await checkPassword(body.password))) {
    await new Promise((resolve) => setTimeout(resolve, FAIL_DELAY_MS));
    return NextResponse.json({ code: 'INVALID_PASSWORD', message: 'Неправильний пароль' }, { status: 401 });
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
}
