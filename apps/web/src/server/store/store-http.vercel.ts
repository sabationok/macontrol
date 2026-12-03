import 'server-only';
import { createHash } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { StoreRuleError } from './store-commands';
import { StoreUnavailableError } from './store-redis.vercel';
import { ADMIN_COOKIE, ADMIN_MAX_AGE, StoreHttpError } from './store-service.vercel';

/** Тіло більше за це — відмова до розбору: виконавець не приймає великих записів. */
const MAX_BODY_BYTES = 1024 * 1024;

/** Однакова обгортка роутів стору: помилки — `{ code, message }` зі своїм статусом, решта — 500 без подробиць. */
export async function handle(run: () => Promise<NextResponse | object>): Promise<NextResponse> {
  try {
    const out = await run();
    return out instanceof NextResponse ? out : NextResponse.json(out);
  } catch (error) {
    if (error instanceof StoreHttpError) return NextResponse.json({ code: error.code, message: error.message }, { status: error.status });
    if (error instanceof StoreRuleError) return NextResponse.json({ code: error.code, message: error.message }, { status: 400 });
    if (error instanceof StoreUnavailableError) return NextResponse.json({ code: 'STORE_UNAVAILABLE', message: error.message }, { status: 503 });
    console.error('[store]', error);
    return NextResponse.json({ code: 'STORE_UNAVAILABLE', message: 'Помилка сховища' }, { status: 500 });
  }
}

export async function readBody(request: NextRequest): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw new StoreHttpError(413, 'BAD_REQUEST', 'Завеликий запит');
  try {
    const body = JSON.parse(text || '{}') as unknown;
    if (body && typeof body === 'object' && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    // нижче
  }
  throw new StoreHttpError(400, 'BAD_REQUEST', 'Тіло — JSON-об’єкт');
}

/**
 * Хто стукає — для лічильника невдалих паролів: хеш IP. Vercel сам перезаписує `x-real-ip` / `x-forwarded-for`,
 * клієнт їх не підробить. Сирий IP у Redis не пишеться.
 */
export function clientOf(request: NextRequest): string {
  const ip = request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  // IPv6: одна мережа /64 — один клієнт, інакше адреси в ній перебираються без ліміту.
  const group = ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip;
  return createHash('sha256').update(group).digest('hex').slice(0, 16);
}

export const cookieReader = (request: NextRequest) => (name: string) => request.cookies.get(name)?.value;

export function withAdminCookie(response: NextResponse, prefix: string, value: string | null): NextResponse {
  response.cookies.set(ADMIN_COOKIE(prefix), value ?? '', {
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    path: '/',
    maxAge: value ? ADMIN_MAX_AGE : 0,
  });
  return response;
}
