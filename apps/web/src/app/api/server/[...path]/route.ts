import { NextResponse, type NextRequest } from 'next/server';
import { previewServer } from '@/server/preview-server.vercel';

export const dynamic = 'force-dynamic';

/** Що з API сервера прев'ю пускаємо: лише інтерфейс (індекс, сторінки, події, живий канал). */
const ALLOWED = /^api\/ui\/(shell|pages\/[^/]+|events|live)$/;
/** Заголовки відповіді сервера, які несемо браузеру. */
const PASS_HEADERS = ['content-type', 'etag', 'cache-control'];

type Context = { params: Promise<{ path: string[] }> };

/**
 * Проксі до сервера stage preview (Next ↔ Nest, owner 2026-12-09): браузер кличе лише Next, а Next додає головний
 * токен сервера прев'ю. Тіло відповіді (і NDJSON живого каналу) йде потоком, як є. Сервера немає — 404, і прев'ю
 * лишається на знімку dev.
 */
async function forward(request: NextRequest, { params }: Context): Promise<Response> {
  const server = previewServer();
  const path = (await params).path.join('/');
  if (!server || !ALLOWED.test(path)) return NextResponse.json({ ok: false, error: { code: 'NOT_FOUND', message: 'Немає' } }, { status: 404 });
  const headers = new Headers({ Authorization: `Bearer ${server.token}`, 'Content-Type': 'application/json' });
  const tag = request.headers.get('if-none-match');
  if (tag) headers.set('If-None-Match', tag);
  let upstream: Response;
  try {
    upstream = await fetch(`${server.url}/${path}${request.nextUrl.search}`, {
      method: request.method,
      headers,
      body: request.method === 'POST' ? await request.text() : undefined,
      cache: 'no-store',
      signal: request.signal,
    });
  } catch {
    return NextResponse.json({ ok: false, error: { code: 'SERVER_UNAVAILABLE', message: "Сервер прев'ю недоступний" } }, { status: 502 });
  }
  const out = new Headers();
  for (const name of PASS_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) out.set(name, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers: out });
}

export const GET = forward;
export const POST = forward;
