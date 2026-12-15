import 'server-only';
import { createHash } from 'node:crypto';
import { isIPv4, isIPv6 } from 'node:net';
import { NextResponse, type NextRequest } from 'next/server';
import { ADMIN_COOKIE, ADMIN_MAX_AGE } from './store-service.vercel';
export { readBody } from '../api/read-body';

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
