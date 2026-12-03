import { NextResponse, type NextRequest } from 'next/server';
import { cookieReader, handle, readBody, withAdminCookie } from '@/server/store/store-http.vercel';
import { storeService } from '@/server/store/store-service.vercel';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Ctx = { params: Promise<{ prefix: string }> };

/** `GET`: TTL і видані токени (кука керування). */
export const GET = (request: NextRequest, { params }: Ctx) =>
  handle(async () => storeService.details(await storeService.requireAdmin((await params).prefix, cookieReader(request))));

/** `PATCH` `{ ttlDays?, password? }`. Новий пароль — нова кука, старі гаснуть. */
export const PATCH = (request: NextRequest, { params }: Ctx) =>
  handle(async () => {
    const meta = await storeService.requireAdmin((await params).prefix, cookieReader(request));
    const body = await readBody(request);
    const next = await storeService.update(meta, { ttlDays: body.ttlDays, password: body.password });
    const response = NextResponse.json(await storeService.details(next));
    return body.password !== undefined ? withAdminCookie(response, next.name, storeService.adminCookie(next)) : response;
  });

/** `DELETE`: префікс з усіма даними й токенами. */
export const DELETE = (request: NextRequest, { params }: Ctx) =>
  handle(async () => {
    const meta = await storeService.requireAdmin((await params).prefix, cookieReader(request));
    await storeService.remove(meta);
    return withAdminCookie(NextResponse.json({ ok: true }), meta.name, null);
  });
