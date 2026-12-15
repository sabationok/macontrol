// TODO(cleanup): тимчасовий вхід Vercel-збірки, поки в неї немає ключа до Envify і справжньої авторизації (Nest auth).
import { publicRoute } from '@/server/api';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/server/web-login.vercel';

export const dynamic = 'force-dynamic';

/** `POST /api/auth/logout`: стирає куку сесії. */
export const POST = publicRoute().handle(async () => {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, '', { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 0 });
  return response;
});
