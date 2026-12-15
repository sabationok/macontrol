import type { StoreRedis } from './store-redis.vercel';

const encoder = new TextEncoder();
const KEEP_ALIVE_MS = 25_000;

export function createUiEvents(provider: Pick<StoreRedis, 'subscribe'>, channel: string) {
  const streams = new Set<ReadableStreamDefaultController<Uint8Array>>();
  let unsubscribe: (() => void) | undefined;
  let heartbeat: ReturnType<typeof setInterval>;

  function broadcast(frame: string) {
    const bytes = encoder.encode(frame);
    for (const stream of streams) stream.enqueue(bytes);
  }

  function publish(raw: string) {
    // A publisher cannot inject SSE fields or break another client's stream.
    try {
      const event = JSON.parse(raw);
      if (['pulse', 'state.patch', 'layout.changed'].includes(event?.type)) {
        broadcast(`data: ${JSON.stringify(event)}\n\n`);
      }
    } catch { /* Ignore malformed publications. */ }
  }

  return (signal: AbortSignal) => {
    let stream: ReadableStreamDefaultController<Uint8Array>;
    function detach() {
      signal.removeEventListener('abort', abort);
      if (!streams.delete(stream) || streams.size) return;
      clearInterval(heartbeat);
      unsubscribe?.();
      unsubscribe = undefined;
    }
    function abort() {
      detach();
      stream.close();
    }
    return new ReadableStream<Uint8Array>({
      start(controller) {
        stream = controller;
        if (signal.aborted) return stream.close();
        streams.add(stream);
        signal.addEventListener('abort', abort, { once: true });
        stream.enqueue(encoder.encode(': connected\n\n'));
        if (streams.size === 1) heartbeat = setInterval(() => broadcast(': keep-alive\n\n'), KEEP_ALIVE_MS);
        // Existing streams stay idle after a drop. Only a new browser can reopen the channel.
        unsubscribe ??= provider.subscribe(channel, publish, () => { unsubscribe = undefined; });
      },
      cancel: detach,
    });
  };
}
