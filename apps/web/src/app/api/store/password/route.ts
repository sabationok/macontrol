import { storeTokenRoute } from '@/server/api';
import { storeService } from '@/server/store/store-service.vercel';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** `POST /api/store/password` (`StorePasswordBody`), Bearer — токен префікса: новий пароль діє одразу. */
export const POST = storeTokenRoute().handle(async ({ json, meta }) => {
  const body = await json();
  await storeService.changePassword(meta, body.password);
  return { ok: true };
});
