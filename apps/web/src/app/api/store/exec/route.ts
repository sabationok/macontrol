import { storeTokenRoute } from '@/server/api';
import { storeService } from '@/server/store/store-service.vercel';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * `POST /api/store/exec` (`StoreExecBody`), Bearer — токен префікса. Префікс береться з токена, ключі в командах —
 * відносно нього. Відповідь — `StoreExecResponse`, результат на місці кожної команди.
 */
export const POST = storeTokenRoute().handle(async ({ json, meta }) => {
  return storeService.exec(meta, await json());
});
