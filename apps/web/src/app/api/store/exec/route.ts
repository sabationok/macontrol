import type { NextRequest } from 'next/server';
import { handle, readBody } from '@/server/store/store-http.vercel';
import { storeService } from '@/server/store/store-service.vercel';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * `POST /api/store/exec` (`StoreExecBody`), Bearer — токен префікса. Префікс береться з токена, ключі в командах —
 * відносно нього. Відповідь — `StoreExecResponse`, результат на місці кожної команди.
 */
export const POST = (request: NextRequest) =>
  handle(async () => {
    const meta = await storeService.requireToken(request.headers.get('authorization'));
    return storeService.exec(meta, await readBody(request));
  });
