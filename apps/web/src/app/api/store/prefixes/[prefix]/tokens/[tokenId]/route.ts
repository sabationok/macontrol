import { NextResponse, type NextRequest } from 'next/server';
import { cookieReader, handle } from '@/server/store/store-http.vercel';
import { storeService } from '@/server/store/store-service.vercel';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** `DELETE`: відкликати токен; клієнт із ним одразу отримує 401. */
export const DELETE = (request: NextRequest, { params }: { params: Promise<{ prefix: string; tokenId: string }> }) =>
  handle(async () => {
    const { prefix, tokenId } = await params;
    const meta = await storeService.requireAdmin(prefix, cookieReader(request));
    await storeService.revokeToken(meta, tokenId);
    return NextResponse.json({ ok: true });
  });
