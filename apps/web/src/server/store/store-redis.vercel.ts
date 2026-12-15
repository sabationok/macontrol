import { HttpException } from '../api/http-exception.ts';
import 'server-only';
import type { StoreExecResult } from '@macontrol/contracts';

/** Спільний інтерфейс сховища вебу для Upstash REST і Redis TCP. */
export interface StoreRedis {
  subscribe(channel: string, onMessage: (message: string) => void, onEnd?: () => void): () => void;
  readonly isConfigured: boolean;
  command<T = unknown>(command: (string | number)[]): Promise<T>;
  /** Кожна команда зі своїм `result` / `error`; `atomic` — MULTI/EXEC. */
  pipeline(commands: (string | number)[][], atomic?: boolean): Promise<StoreExecResult[]>;
}

export class StoreUnavailableError extends HttpException<'STORE_UNAVAILABLE'> {
  constructor(message: string) {
    super(503, 'STORE_UNAVAILABLE', message);
  }
}

/** Запис потребує повного токена: `UPSTASH_REDIS_REST_TOKEN` або `KV_REST_API_TOKEN` (не read-only з маркетплейсу). */
function credentials() {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  return url && token ? { url, token } : null;
}

async function post(path: string, body: unknown): Promise<unknown> {
  const creds = credentials();
  if (!creds) throw new StoreUnavailableError('Upstash не налаштовано в проєкті');
  const res = await fetch(`${creds.url}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${creds.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => null)) as unknown;
  if (!res.ok && !Array.isArray(data)) throw new StoreUnavailableError(`Upstash ${res.status}`);
  return data;
}

async function streamChannel(channel: string, onMessage: (message: string) => void, signal: AbortSignal) {
  const creds = credentials();
  if (!creds) return;
  const response = await fetch(`${creds.url}/subscribe/${encodeURIComponent(channel)}`, {
    headers: { Authorization: `Bearer ${creds.token}`, Accept: 'text/event-stream' },
    signal,
    cache: 'no-store',
  });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    return;
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  const prefix = `message,${channel},`;
  let buffer = '';
  while (!signal.aborted) {
    const { done, value } = await reader.read();
    if (done) return;
    const lines = (buffer + value).split('\n');
    buffer = lines.pop()!;
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data.startsWith(prefix) && !signal.aborted) onMessage(data.slice(prefix.length));
    }
  }
}

export const upstashStore: StoreRedis = {
  get isConfigured() {
    return credentials() !== null;
  },
  subscribe(channel, onMessage, onEnd) {
    const controller = new AbortController();
    const end = () => {
      if (!controller.signal.aborted) onEnd?.();
    };
    void streamChannel(channel, onMessage, controller.signal).then(end, end);
    return () => controller.abort();
  },
  async command<T>(command: (string | number)[]) {
    const data = (await post('', command)) as { result?: T; error?: string };
    if (data?.error) throw new Error(data.error);
    return data.result as T;
  },
  async pipeline(commands, atomic = false) {
    const data = await post(atomic ? '/multi-exec' : '/pipeline', commands);
    if (Array.isArray(data)) return data as StoreExecResult[];
    // Транзакцію Upstash відхиляє цілком: та сама помилка на кожну команду.
    const error = (data as { error?: string } | null)?.error ?? 'помилка Upstash';
    return commands.map(() => ({ error }));
  },
};
