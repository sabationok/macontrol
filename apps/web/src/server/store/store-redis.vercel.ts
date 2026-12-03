import 'server-only';
import type { StoreExecResult } from '@macontrol/contracts';

/**
 * Сховище міні-стору за інтерфейсом: зараз Upstash REST (зручно для serverless — без пулу з'єднань). Звичайний Redis
 * по TCP теж ліг би сюди (Node runtime, не edge). Ключ запису є лише тут, на сервері Vercel.
 */
export interface StoreRedis {
  readonly isConfigured: boolean;
  command<T = unknown>(command: (string | number)[]): Promise<T>;
  /** Кожна команда зі своїм `result` / `error`; `atomic` — MULTI/EXEC. */
  pipeline(commands: (string | number)[][], atomic?: boolean): Promise<StoreExecResult[]>;
}

export class StoreUnavailableError extends Error {}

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

export const upstashStore: StoreRedis = {
  get isConfigured() {
    return credentials() !== null;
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
