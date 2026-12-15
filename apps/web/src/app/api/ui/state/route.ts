import { sessionRoute, UiNotFoundException } from '@/server/api';
import { STORE_UI_KEYS, type StateFull } from '@macontrol/contracts';
import { NextResponse } from 'next/server';
import { readStage, readUi } from '@/server/stage-config.vercel';

export const dynamic = 'force-dynamic';

/**
 * AppState з префікса свого stage у сховищі (`ui:state`, scope all — агент уже відфільтрував локальні гілки). ETag
 * `"all:<префікс>:state:<rev>:<pulse>"` і `private, no-cache`: ті самі `rev` і пульс — `304`. Немає ключа — `404`, вузли
 * малюються як прийшли.
 */
export const GET = sessionRoute().handle(async ({ req: request }) => {
  const read = await readUi(readStage() === 'preview' ? [STORE_UI_KEYS.state] : [STORE_UI_KEYS.state, STORE_UI_KEYS.pulse]);
  if (!read.values) throw new UiNotFoundException(read.reason);
  const [raw, pulseAt = null] = read.values;
  if (!raw) throw new UiNotFoundException('стейту немає');
  const full = JSON.parse(raw) as StateFull;
  const etag = `"all:${read.prefix}:state:${full.rev}:${pulseAt ?? ''}"`;
  const headers = { ETag: etag, 'Cache-Control': 'private, no-cache' };
  if (request.headers.get('if-none-match') === etag) return new NextResponse(null, { status: 304, headers });
  return NextResponse.json({ ...full, pulseAt }, { headers });
});
