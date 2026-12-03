import { NextResponse, type NextRequest } from 'next/server';
import { handle, readBody, withAdminCookie, clientOf } from '@/server/store/store-http.vercel';
import { storeService } from '@/server/store/store-service.vercel';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Ctx = { params: Promise<{ prefix: string }> };

/** `POST` `{ password }` → кука керування префіксом на 2 год. */
export const POST = (request: NextRequest, { params }: Ctx) =>
  handle(async () => {
    const meta = await storeService.requireMeta((await params).prefix);
    await storeService.checkPassword(meta, (await readBody(request)).password, clientOf(request));
    return withAdminCookie(NextResponse.json({ ok: true }), meta.name, storeService.adminCookie(meta));
  });

/** `DELETE`: вийти з керування. */
export const DELETE = (_request: NextRequest, { params }: Ctx) =>
  handle(async () => withAdminCookie(NextResponse.json({ ok: true }), (await params).prefix, null));
