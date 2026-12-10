import { STORE_UI_KEYS, type UiPageLayout } from '@macontrol/contracts';
import { NextResponse, type NextRequest } from 'next/server';
import { toPublicLayout } from '@/server/public-layout.vercel';
import { fillMockCharts, TICK_MS } from '@/server/mock/mock-charts.vercel';
import { readStage, readUi } from '@/server/stage-config.vercel';

export const dynamic = 'force-dynamic';

/**
 * Одна сторінка з префікса свого stage у сховищі (`ui:page:<id>`), без QR і `copy`. ETag
 * `"all:<префікс>:<rev>"` і `private, no-cache`:
 * браузер щоразу звіряється, той самий `rev` — `304` без тіла. Немає сторінки — `404`.
 * На stage preview графіки знімка отримують згенеровані точки (`fillMockCharts`), і ETag такої сторінки міняється раз
 * на `TICK_MS`: опитування клієнта бачить нові значення.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ pageId: string }> }) {
  const { pageId } = await params;
  const read = await readUi([STORE_UI_KEYS.page(pageId)]);
  if (!read.values) return NextResponse.json({ reason: read.reason }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const [raw] = read.values;
  if (!raw) return NextResponse.json({ reason: 'сторінки немає' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const now = Date.now();
  const stored = JSON.parse(raw) as UiPageLayout;
  const mock = readStage() === 'preview' ? fillMockCharts(stored, now) : { layout: stored, changed: false };
  const page = mock.layout;
  const etag = mock.changed ? `"all:${read.prefix}:${page.rev}:t${Math.floor(now / TICK_MS)}"` : `"all:${read.prefix}:${page.rev}"`;
  const headers = { ETag: etag, 'Cache-Control': 'private, no-cache' };
  if (request.headers.get('if-none-match') === etag) return new NextResponse(null, { status: 304, headers });
  return NextResponse.json(toPublicLayout(page), { headers });
}
