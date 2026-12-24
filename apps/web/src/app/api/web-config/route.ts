import { previewOpenRoute, HttpException } from '@/server/api';
import { NextResponse } from 'next/server';
import { isGlassBlur, type WebConfigPatch } from '@/shell/web-config';
import { isStoreConfigured } from '@/server/store/store-provider.vercel';
import { readWebConfig, updateWebConfig } from '@/server/web-config.vercel';

export const dynamic = 'force-dynamic';

/** Конфіг Web UI цього stage: GET читає, PUT змінює окремі поля. Без сховища — 503, клієнт лишає вигляд за замовчуванням. */
function requireStore() {
  if (!isStoreConfigured()) throw new HttpException(503, 'STORE_UNAVAILABLE', 'Сховища немає: конфіг вебу не зберігається');
}

export const GET = previewOpenRoute().guard(requireStore).handle(async () => {
  return NextResponse.json(await readWebConfig(), { headers: { 'Cache-Control': 'no-store' } });
});

export const PUT = previewOpenRoute().guard(requireStore).handle(async ({ req: request }) => {
  const body = (await request.json().catch(() => null)) as WebConfigPatch | null;
  if (!body || !isGlassBlur(body.glassBlur)) {
    throw new HttpException(400, 'BAD_GLASS_BLUR', 'Розмиття: ціле число px від 0 до 80');
  }
  return NextResponse.json(await updateWebConfig({ glassBlur: body.glassBlur }));
});
