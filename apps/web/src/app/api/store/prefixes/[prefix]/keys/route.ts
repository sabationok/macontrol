import { storeAdminRoute } from '@/server/api';
import { storeService } from '@/server/store/store-service.vercel';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** `GET ?cursor=`: сторінка ключів префікса (тип і TTL, без значень). */
export const GET = storeAdminRoute().handle(async ({ query, meta }) => {
  return storeService.keys(meta, query.get('cursor') ?? '0');
});
