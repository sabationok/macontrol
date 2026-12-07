import { NextResponse } from 'next/server';
import { isGlassBlur, type WebConfigPatch } from '@/shell/web-config';
import { upstashStore } from '@/server/store/store-redis.vercel';
import { readWebConfig, updateWebConfig } from '@/server/web-config.vercel';

export const dynamic = 'force-dynamic';

/** Конфіг Web UI цього stage: GET читає, PUT змінює окремі поля. Без сховища — 503, клієнт лишає вигляд за замовчуванням. */
function unavailable() {
  if (upstashStore.isConfigured) return null;
  return NextResponse.json({ code: 'STORE_UNAVAILABLE', message: 'Сховища немає: конфіг вебу не зберігається' }, { status: 503 });
}

export async function GET() {
  return unavailable() ?? NextResponse.json(await readWebConfig(), { headers: { 'Cache-Control': 'no-store' } });
}

export async function PUT(request: Request) {
  const blocked = unavailable();
  if (blocked) return blocked;
  const body = (await request.json().catch(() => null)) as WebConfigPatch | null;
  if (!body || !isGlassBlur(body.glassBlur)) {
    return NextResponse.json({ code: 'BAD_GLASS_BLUR', message: 'Розмиття: none, soft, medium або strong' }, { status: 400 });
  }
  return NextResponse.json(await updateWebConfig({ glassBlur: body.glassBlur }));
}
