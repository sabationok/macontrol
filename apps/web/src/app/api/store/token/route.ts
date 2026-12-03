import type { NextRequest } from 'next/server';
import { handle, readBody, clientOf } from '@/server/store/store-http.vercel';
import { storeService } from '@/server/store/store-service.vercel';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** `POST /api/store/token` (`StoreTokenBody`): клієнт обмінює код на токен префікса. */
export const POST = (request: NextRequest) => handle(async () => storeService.exchange(await readBody(request), clientOf(request)));
