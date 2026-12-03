import type { NextRequest } from 'next/server';
import { handle, readBody, clientOf } from '@/server/store/store-http.vercel';
import { storeService } from '@/server/store/store-service.vercel';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * `POST /api/store/authorize`: форма сторінки Connect. Пароль префікса (або `create` для нового) → `{ redirect }`
 * на loopback клієнта з одноразовим кодом і `state`. Сторінка сама переходить туди.
 */
export const POST = (request: NextRequest) =>
  handle(async () => {
    const body = await readBody(request);
    const create = body.create && typeof body.create === 'object' ? (body.create as { ttlDays?: unknown }) : null;
    return { redirect: await storeService.authorize({ ...body, create } as Parameters<typeof storeService.authorize>[0], clientOf(request)) };
  });
