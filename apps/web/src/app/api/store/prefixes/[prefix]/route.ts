import { NextResponse } from 'next/server';
import { storeAdminRoute } from '@/server/api';
import { withAdminCookie } from '@/server/store/store-http.vercel';
import { storeService } from '@/server/store/store-service.vercel';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** `GET`: TTL і видані токени (кука керування). */
export const GET = storeAdminRoute().handle(async ({ meta }) => storeService.details(meta));

/** `PATCH` `{ ttlDays?, password? }`. Новий пароль — нова кука, старі гаснуть. */
export const PATCH = storeAdminRoute().handle(async ({ json, meta }) => {
  const body = await json();
  const next = await storeService.update(meta, { ttlDays: body.ttlDays, password: body.password });
  const response = NextResponse.json(await storeService.details(next));
  return body.password !== undefined ? withAdminCookie(response, next.name, storeService.adminCookie(next)) : response;
});

/** `DELETE`: префікс з усіма даними й токенами. */
export const DELETE = storeAdminRoute().handle(async ({ meta }) => {
  await storeService.remove(meta);
  return withAdminCookie(NextResponse.json({ ok: true }), meta.name, null);
});
