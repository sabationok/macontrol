import { NextResponse } from 'next/server';
import { storeAdminRoute } from '@/server/api';
import { storeService } from '@/server/store/store-service.vercel';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** `DELETE`: відкликати токен; клієнт із ним одразу отримує 401. */
export const DELETE = storeAdminRoute<{ prefix: string; tokenId: string }>().handle(async ({ params, meta }) => {
  await storeService.revokeToken(meta, params.tokenId);
  return NextResponse.json({ ok: true });
});
