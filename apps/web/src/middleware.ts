// TODO(cleanup): тимчасовий вхід Vercel-збірки, поки в неї немає ключа до Envify і справжньої авторизації (Nest auth).
import { NextResponse, type NextRequest } from 'next/server';
import { isPreviewStage } from '@/mocks/preview-stage';
import { isSessionValid, SESSION_COOKIE } from '@/server/web-login.vercel';

// Доступ до API перевіряють самі маршрути.
export async function middleware(request: NextRequest) {
  if (isPreviewStage() && (request.method === 'GET' || request.method === 'HEAD')) return NextResponse.next();
  if (await isSessionValid(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();
  const { pathname, search } = request.nextUrl;
  const login = new URL('/app/login', request.url);
  login.searchParams.set('next', `${pathname}${search}`);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ['/', '/app', '/app/((?!(?:login|store|connect)(?:/|$)|.*\\.(?:png|svg|ico|webmanifest)$).*)'],
};
