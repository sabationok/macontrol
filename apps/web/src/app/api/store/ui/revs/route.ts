import type { NextRequest } from 'next/server';
import { handle } from '@/server/store/store-http.vercel';
import { storeService } from '@/server/store/store-service.vercel';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = (request: NextRequest) =>
  handle(async () => {
    const meta = await storeService.requireToken(request.headers.get('authorization'));
    return storeService.uiRevs(meta);
  });
