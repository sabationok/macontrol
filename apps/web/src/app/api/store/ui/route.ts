import type { NextRequest } from 'next/server';
import { handle, readUiBody } from '@/server/store/store-http.vercel';
import { storeService } from '@/server/store/store-service.vercel';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = (request: NextRequest) =>
  handle(async () => {
    const meta = await storeService.requireToken(request.headers.get('authorization'));
    return storeService.publishUi(meta, await readUiBody(request));
  });
