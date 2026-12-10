import { NextResponse } from 'next/server';
import { isSnapshotInterval, type SnapshotSettingsBody } from '@/mocks/preview-snapshot-config';
import { readSnapshotSettings, refreshSnapshotNow, setSnapshotInterval } from '@/server/mock/dev-snapshot.vercel';
import { upstashStore } from '@/server/store/store-redis.vercel';
import { readStage } from '@/server/stage-config.vercel';

export const dynamic = 'force-dynamic';

/** Копія dev на stage preview: інтервал оновлення і «Оновити зараз». Лише на preview; на dev і production — 404. */
function unavailable() {
  if (readStage() !== 'preview') return NextResponse.json({ code: 'NOT_FOUND' }, { status: 404 });
  if (!upstashStore.isConfigured) return NextResponse.json({ code: 'STORE_UNAVAILABLE', message: 'Сховища немає: копії dev теж' }, { status: 503 });
  return null;
}

export async function GET() {
  return unavailable() ?? NextResponse.json(await readSnapshotSettings(), { headers: { 'Cache-Control': 'no-store' } });
}

export async function PUT(request: Request) {
  const blocked = unavailable();
  if (blocked) return blocked;
  const body = (await request.json().catch(() => null)) as Partial<SnapshotSettingsBody> | null;
  if (!isSnapshotInterval(body?.intervalMinutes)) return NextResponse.json({ code: 'BAD_INTERVAL', message: 'Інтервал: 1, 5 або 10 хв' }, { status: 400 });
  return NextResponse.json(await setSnapshotInterval(body.intervalMinutes));
}

export async function POST() {
  return unavailable() ?? NextResponse.json(await refreshSnapshotNow());
}
