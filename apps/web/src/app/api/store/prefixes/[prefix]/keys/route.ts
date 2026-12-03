import type { NextRequest } from 'next/server';
import { cookieReader, handle } from '@/server/store/store-http.vercel';
import { storeService } from '@/server/store/store-service.vercel';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** `GET ?cursor=`: сторінка ключів префікса (тип і TTL, без значень). */
export const GET = (request: NextRequest, { params }: { params: Promise<{ prefix: string }> }) =>
  handle(async () => {
    const meta = await storeService.requireAdmin((await params).prefix, cookieReader(request));
    return storeService.keys(meta, request.nextUrl.searchParams.get('cursor') ?? '0');
  });
