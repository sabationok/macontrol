// TODO(cleanup): тимчасовий вхід Vercel-збірки, поки в неї немає ключа до Envify і справжньої авторизації (Nest auth).
import { NextResponse, type NextRequest } from 'next/server';
import { isPreviewAvailable, PREVIEW_COOKIE } from '@/mocks/preview-flag';
import { isSessionValid, SESSION_COOKIE } from '@/server/web-login.vercel';

/** Прев'ю без входу: лише читання і лише не на проді. Пароль потрібен для запису (owner, 2026-12-03). */
function isPreviewRead(request: NextRequest): boolean {
  const read = request.method === 'GET' || request.method === 'HEAD';
  return read && isPreviewAvailable() && request.cookies.get(PREVIEW_COOKIE)?.value === '1';
}

/**
 * Лише Vercel-збірка (`.ts` є в її `pageExtensions`, у local — немає): без сесії сторінки ведуть на `/app/login`,
 * а `/api/ui/*` віддає 401. Вхід, вихід, статика й іконки відкриті. Прев'ю (кука `mc_preview`) читає без входу.
 * Міні-стор (`/app/store`, `/app/connect`, `/api/store/*`) має свій доступ — пароль і токен префікса, без входу дашборду.
 */
export async function middleware(request: NextRequest) {
  if (isPreviewRead(request)) return NextResponse.next();
  if (await isSessionValid(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith('/api/')) return NextResponse.json({ code: 'UNAUTHORIZED', message: 'Потрібен вхід' }, { status: 401 });
  const login = new URL('/app/login', request.url);
  login.searchParams.set('next', `${pathname}${search}`);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ['/((?!app/login|app/store|app/connect|api/auth/|api/store/|_next/|favicon|manifest|icon|apple-icon|.*\\.(?:png|svg|ico|webmanifest)$).*)'],
};
