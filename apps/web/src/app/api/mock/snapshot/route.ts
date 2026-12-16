import { previewOpenRoute, previewOnly, HttpException } from '@/server/api';
import { NextResponse } from 'next/server';
import { isSnapshotInterval, type SnapshotSettingsBody } from '@/mocks/preview-snapshot-config';
import { readSnapshotSettings, refreshSnapshotNow, setSnapshotInterval } from '@/server/mock/dev-snapshot.vercel';
import { isStoreConfigured } from '@/server/store/store-provider.vercel';

export const dynamic = 'force-dynamic';

/** Копія dev на stage preview: інтервал оновлення і «Оновити зараз». Лише на preview; на dev і production — 404. */
function requireStore() {
  if (!isStoreConfigured()) throw new HttpException(503, 'STORE_UNAVAILABLE', 'Сховища немає: копії dev теж');
}

export const GET = previewOpenRoute().guard(previewOnly).guard(requireStore).handle(async () => {
  return NextResponse.json(await readSnapshotSettings(), { headers: { 'Cache-Control': 'no-store' } });
});

export const PUT = previewOpenRoute().guard(previewOnly).guard(requireStore).handle(async ({ req: request }) => {
  const body = (await request.json().catch(() => null)) as Partial<SnapshotSettingsBody> | null;
  if (!isSnapshotInterval(body?.intervalMinutes)) throw new HttpException(400, 'BAD_INTERVAL', 'Інтервал: 1, 5 або 10 хв');
  return NextResponse.json(await setSnapshotInterval(body.intervalMinutes));
});

export const POST = previewOpenRoute().guard(previewOnly).guard(requireStore).handle(async () => {
  return NextResponse.json(await refreshSnapshotNow());
});
