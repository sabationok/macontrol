import { NextResponse, type NextRequest } from 'next/server';
import { handle } from '@/server/store/store-http.vercel';
import { storeService } from '@/server/store/store-service.vercel';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const DELETE = (request: NextRequest) =>
  handle(async () => {
    const meta = await storeService.requireToken(request.headers.get('authorization'));
    await storeService.dropAlive(meta);
    return new NextResponse(null, { status: 204 });
  });
