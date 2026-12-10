import 'server-only';
import { createHash } from 'node:crypto';
import { isIPv4, isIPv6 } from 'node:net';
import { STORE_UI_MAX_BODY_BYTES } from '@macontrol/contracts';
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
  return parseBody(text || '{}');
}

export async function readUiBody(request: NextRequest): Promise<Record<string, unknown>> {
  const tooLarge = () => new StoreHttpError(413, 'PAYLOAD_TOO_LARGE', 'Завеликий запит');
  if (Number(request.headers.get('content-length')) > STORE_UI_MAX_BODY_BYTES) throw tooLarge();
  const text = await request.text();
  if (Buffer.byteLength(text, 'utf8') > STORE_UI_MAX_BODY_BYTES) throw tooLarge();
  return parseBody(text);
}

function parseBody(text: string): Record<string, unknown> {
  try {
    const body = JSON.parse(text) as unknown;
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
  const group = clientGroup(ip);
  return createHash('sha256').update(group).digest('hex').slice(0, 16);
}

/**
 * Група адрес одного клієнта: IPv4 як є (зокрема з `::ffff:a.b.c.d`), IPv6 — розгорнута й обрізана до мережі /64,
 * інакше адреси в ній (і різні записи однієї адреси через `::`) перебиралися б без ліміту.
 */
export function clientGroup(ip: string): string {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)?.[1];
  if (mapped && isIPv4(mapped)) return mapped;
  if (!isIPv6(ip)) return ip;
  const [head, tail = ''] = ip.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = ip.includes('::') && tail ? tail.split(':') : [];
  const groups = ip.includes('::') ? [...left, ...Array(8 - left.length - right.length).fill('0'), ...right] : left;
  return groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':') + '::/64';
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
