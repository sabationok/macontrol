import { sessionRoute } from '@/server/api';
import { STORE_STAGE_PREFIX, STORE_UI_CHANNEL } from '@macontrol/contracts';
import { readStage } from '@/server/stage-config.vercel';
import { getStoreClient } from '@/server/store/store-provider.vercel';
import { createUiEvents } from '@/server/store/ui-events';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

let openStream: ReturnType<typeof createUiEvents> | undefined;

export const GET = sessionRoute().handle(({ req: request }) => {
  const stage = readStage();
  if (stage === 'preview') return new Response(null, { status: 204 });
  openStream ??= createUiEvents(getStoreClient(), STORE_UI_CHANNEL(STORE_STAGE_PREFIX[stage]));
  return new Response(openStream(request.signal), {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'private, no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
});
