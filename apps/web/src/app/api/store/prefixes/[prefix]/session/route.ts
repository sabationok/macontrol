import { NextResponse } from 'next/server';
import { publicRoute } from '@/server/api';
import { clientOf, withAdminCookie } from '@/server/store/store-http.vercel';
import { storeService } from '@/server/store/store-service.vercel';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** `POST` `{ password }` → кука керування префіксом на 2 год. */
export const POST = publicRoute<{ prefix: string }>().handle(async ({ req, params, json }) => {
  const meta = await storeService.requireMeta(params.prefix);
  await storeService.checkPassword(meta, (await json()).password, clientOf(req));
  return withAdminCookie(NextResponse.json({ ok: true }), meta.name, storeService.adminCookie(meta));
});

/** `DELETE`: вийти з керування. */
export const DELETE = publicRoute<{ prefix: string }>().handle(async ({ params }) => withAdminCookie(NextResponse.json({ ok: true }), params.prefix, null));
