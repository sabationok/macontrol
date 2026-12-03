import type { NextRequest } from 'next/server';
import { handle, readBody } from '@/server/store/store-http.vercel';
import { storeService } from '@/server/store/store-service.vercel';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** `POST /api/store/password` (`StorePasswordBody`), Bearer — токен префікса: новий пароль діє одразу. */
export const POST = (request: NextRequest) =>
  handle(async () => {
    const meta = await storeService.requireToken(request.headers.get('authorization'));
    const body = await readBody(request);
    await storeService.changePassword(meta, body.password);
    return { ok: true };
  });
