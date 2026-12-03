import { NextResponse, type NextRequest } from 'next/server';
import { handle, readBody, withAdminCookie } from '@/server/store/store-http.vercel';
import { storeService } from '@/server/store/store-service.vercel';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** `GET /api/store/prefixes`: імена префіксів і скільки ще вільних місць. */
export const GET = () => handle(() => storeService.list());

/** `POST /api/store/prefixes` `{ name, password, ttlDays? }`: «довіра першим трьом». Одразу ставить куку керування. */
export const POST = (request: NextRequest) =>
  handle(async () => {
    const body = await readBody(request);
    const meta = await storeService.create(body.name, body.password, body.ttlDays);
    return withAdminCookie(NextResponse.json({ name: meta.name }, { status: 201 }), meta.name, storeService.adminCookie(meta));
  });
