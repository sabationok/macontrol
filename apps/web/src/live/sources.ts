import { DEBUG_CORRELATION_HEADER, type LiveMessage, type UiEvent, type UiPageLayout, type UiShell } from '@macontrol/contracts';
import { tabClientId } from './client-id';
import { dataPath, type DataQuery } from '@/sdui/node-data';
import type { DataTransport } from '@/sdui/data-sources';
import { newCorrelationId } from './debug-reporter';
import { callAgent, callAgentNoContent, callAgentTagged, streamAgent, type AgentError, type Tagged } from './pairing/agent-api';

/**
 * Звідки Web UI бере індекс роутів і сторінки і куди шле події. `tag` — ETag попередньої відповіді: `null` у
 * відповідь — версія та сама (`304`). Сторінки `undefined` — її немає (`404`).
 */
export interface UiSource {
  shell(tag: string | null): Promise<Tagged<UiShell | null> | null>;
  page(pageId: string, tag: string | null): Promise<Tagged<UiPageLayout> | null | undefined>;
  send?(event: UiEvent): Promise<void>;
  /**
   * Живий канал стейту й тостів: повідомлення в `onMessage`, поки не обірветься або не скасують `signal`.
   * `onMessage` повертає `false` на пропуск `rev` — тоді канал закривається, і наступне підключення дає повний стейт.
   */
  /** Дані вузлів за запитом. Немає — джерело не вміє (хостований веб): вузли з `data` показують заглушку. */
  data?: DataTransport;
  live?(onMessage: (message: LiveMessage, from?: number) => boolean, signal: AbortSignal): Promise<void>;
}

/**
 * Кінець `live` для джерела без каналу (знімок): стейт прочитано один раз, далі канал «тримається» до
 * `signal`. Повернутися одразу не можна: `useLiveState` сприйняв би це як обрив і читав би знову, тобто опитував.
 */
export function holdUntilAbort(signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) resolve();
    else signal.addEventListener('abort', () => resolve(), { once: true });
  });
}

/** NDJSON з тіла відповіді: рядок за рядком, порожні (keepalive) пропускаються. */
export async function readLines(res: Response, onLine: (line: string) => boolean): Promise<void> {
  const reader = (res.body as ReadableStream<Uint8Array>).getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    let newline = buffer.indexOf('\n');
    while (newline >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (line && !onLine(line)) {
        await reader.cancel();
        return;
      }
      newline = buffer.indexOf('\n');
    }
  }
}

/**
 * Web UI на Mac: `GET /api/ui/shell`, `GET /api/ui/pages/:pageId` і `POST /api/ui/events`. Як іде запит (кукі
 * Tailscale чи шифрований канал), вирішує `callAgent`. `base` — адреса перед сервером, порожній — сам сервер.
 */
export function localSource(base = ''): UiSource {
  return {
    shell: (tag) => callAgentTagged<UiShell>('/api/ui/shell', tag, base),
    async page(pageId, tag) {
      try {
        return await callAgentTagged<UiPageLayout>(`/api/ui/pages/${encodeURIComponent(pageId)}`, tag, base);
      } catch (error) {
        if ((error as AgentError).status === 404) return undefined;
        throw error;
      }
    },
    async send(event) {
      const correlationId = event.correlationId ?? newCorrelationId();
      await callAgent<unknown>('/api/ui/events', { method: 'POST', body: JSON.stringify({ ...event, correlationId }), headers: { [DEBUG_CORRELATION_HEADER]: correlationId } }, base);
    },
    data: {
      async fetch(source, query: DataQuery, tag) {
        const reply = await callAgentTagged<{ value: unknown }>(dataPath(source, query), tag, base);
        return reply ? { tag: reply.tag, value: reply.data.value } : null;
      },
      async watch(sources) {
        await callAgentNoContent('/api/ui/live/watch', { client: tabClientId(), sources }, base);
      },
      async unwatch(sources) {
        await callAgentNoContent('/api/ui/live/unwatch', { client: tabClientId(), sources }, base);
      },
    },
    /** `GET /api/ui/live?client=<id>`: першим рядком `state.full`, далі патчі й тости. */
    async live(onMessage, signal) {
      const res = await streamAgent(`/api/ui/live?client=${tabClientId()}`, signal, base);
      await readLines(res, (line) => onMessage(JSON.parse(line) as LiveMessage));
    },
  };
}
