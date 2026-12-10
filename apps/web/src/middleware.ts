// TODO(cleanup): тимчасовий вхід Vercel-збірки, поки в неї немає ключа до Envify і справжньої авторизації (Nest auth).
import { NextResponse, type NextRequest } from 'next/server';
import { isPreviewStage } from '@/mocks/preview-stage';
import { isSessionValid, SESSION_COOKIE } from '@/server/web-login.vercel';

/**
 * Лише Vercel-збірка (`.ts` є в її `pageExtensions`, у local — немає): без сесії сторінки ведуть на `/app/login`,
 * а `/api/ui/*` віддає 401. Вхід, вихід, статика й іконки відкриті. Stage preview — без входу: там лише моки.
 * Міні-стор (`/app/store`, `/app/connect`, `/api/store/*`) має свій доступ — пароль і токен префікса, без входу дашборду.
 */
export async function middleware(request: NextRequest) {
  // Stage preview без входу лише на читання: там самі моки, а `/api/ui/*` на цьому stage сховища не читає (`readUi`).
  if (isPreviewStage() && (request.method === 'GET' || request.method === 'HEAD')) return NextResponse.next();
  // Копія dev на preview (інтервал і «Оновити»): пише лише в мок-ключі preview, не в dev.
  if (isPreviewStage() && request.nextUrl.pathname === '/api/mock/snapshot') return NextResponse.next();
  // Події в сервер прев'ю (проксі `/api/server/*`): його дані вигадані, вхід не потрібен.
  if (isPreviewStage() && request.nextUrl.pathname === '/api/server/api/ui/events') return NextResponse.next();
  // Конфіг вебу preview (розмиття скла): пише лише в ключ свого stage.
  if (isPreviewStage() && request.nextUrl.pathname === '/api/web-config') return NextResponse.next();
  if (await isSessionValid(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith('/api/')) return NextResponse.json({ code: 'UNAUTHORIZED', message: 'Потрібен вхід' }, { status: 401 });
  const login = new URL('/app/login', request.url);
  login.searchParams.set('next', `${pathname}${search}`);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ['/((?!app/login|app/store|app/connect|api/auth/|api/store/|api/manifest$|_next/|favicon|manifest|icon|apple-icon|.*\\.(?:png|svg|ico|webmanifest)$).*)'],
};
