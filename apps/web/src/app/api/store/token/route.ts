import { publicRoute } from '@/server/api';
import { clientOf } from '@/server/store/store-http.vercel';
import { storeService } from '@/server/store/store-service.vercel';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** `POST /api/store/token` (`StoreTokenBody`): клієнт обмінює код на токен префікса. */
export const POST = publicRoute().handle(async ({ req, json }) => storeService.exchange(await json(), clientOf(req)));
