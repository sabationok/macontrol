import { DEBUG_CORRELATION_HEADER, type AppNextStep, type AppResponse } from '@macontrol/contracts';
import { protectedFetch } from '@/live/protection/protected-fetch';
import { isTailnetHost } from '@/live/tailnet-host';
import { newCorrelationId, reportDebug } from '../debug-reporter';

/** Помилка API агента: код, HTTP-статус і, якщо агент його дав, наступний крок. */
export type AgentError = Error & { code?: string; status: number; next?: AppNextStep };

/** Відповідь з ETag: `tag` — що слати в `If-None-Match` наступного разу. */
export interface Tagged<T> {
  tag: string | null;
  data: T;
}

/**
 * Запит до API агента: успіх — data, помилка — виняток з кодом і HTTP-статусом.
 * base — адреса перед сервером; порожній — сам агент на тому ж сайті: Tailscale —
 * HttpOnly-кукі `mc_*`, будь-яка інша адреса (LAN, цей Mac) — `protectedFetch`: режим кожного маршруту (відкрито, підпис, шифр) дає
 * конфіг сервера.
 */
export async function callAgent<T>(path: string, init: RequestInit = {}, base = ''): Promise<T> {
  return parse<T>(await request(path, init, base));
}

/** POST без тіла відповіді (`204`): не 2xx — виняток зі статусом. */
export async function callAgentNoContent(path: string, body: unknown, base = ''): Promise<void> {
  const res = await request(path, { method: 'POST', body: JSON.stringify(body) }, base);
  if (!res.ok) throw Object.assign(new Error(res.statusText || 'Сервер недоступний'), { status: res.status }) as AgentError;
}

/**
 * GET з `If-None-Match`: `null` — `304`, у клієнта вже та сама версія; інакше дані і новий ETag. Тег ставимо самі,
 * щоб `304` дійшов до коду, а не підмінився кешем браузера: так незмінна сторінка не перемальовується.
 */
export async function callAgentTagged<T>(path: string, tag: string | null, base = ''): Promise<Tagged<T> | null> {
  const res = await request(path, tag ? { headers: { 'If-None-Match': tag } } : {}, base);
  if (res.status === 304) {
    reportDebug({ kind: 'cache.hit', name: `GET ${path}`, correlationId: res.headers.get(DEBUG_CORRELATION_HEADER) ?? undefined });
    return null;
  }
  return { tag: res.headers.get('ETag'), data: await parse<T>(res) };
}

/** Потоковий GET (NDJSON живого каналу): відповідь як є, тіло читає викликач. Не 2xx — виняток зі статусом. */
export async function streamAgent(path: string, signal: AbortSignal, base = ''): Promise<Response> {
  const res = await request(path, { signal, cache: 'no-store' }, base);
  if (!res.ok || !res.body) throw Object.assign(new Error(res.statusText || 'Сервер недоступний'), { status: res.status }) as AgentError;
  return res;
}

/** Заголовки на кожен запит до агента (напр. прев'ю). Ставить оболонка аппки, а не компоненти. */
const extraHeaders = new Map<string, string>();

/** Заголовок на всі наступні запити до агента; `null` — прибрати. */
export function setAgentHeader(name: string, value: string | null): void {
  if (value === null) extraHeaders.delete(name);
  else extraHeaders.set(name, value);
}

async function request(path: string, init: RequestInit, base: string) {
  const headers = new Headers(init.headers);
  for (const [name, value] of extraHeaders) headers.set(name, value);
  headers.set('Content-Type', 'application/json');
  // Id кореляції: сервер пише його в журнал Debug і повертає тим самим заголовком.
  const correlationId = headers.get(DEBUG_CORRELATION_HEADER) ?? newCorrelationId();
  headers.set(DEBUG_CORRELATION_HEADER, correlationId);
  try {
    if (!base && !isTailnetHost()) return await protectedFetch(path, { ...init, headers });
    return await fetch(`${base}${path}`, { ...init, headers });
  } catch (error) {
    // Запит не дійшов до сервера: він про нього не знає, тож доповідаємо (коли звʼязок повернеться).
    if (!init.signal?.aborted) reportDebug({ kind: 'send.failed', name: `${init.method ?? 'GET'} ${path}`, correlationId, message: (error as Error).message });
    throw error;
  }
}

async function parse<T>(res: Response): Promise<T> {
  // Не JSON (агента нема, а відповів хтось інший, або обірвалось з'єднання) — це «сервер недоступний», не збій парсера.
  const body = (await res.json().catch(() => null)) as AppResponse<T> | null;
  if (!body) throw Object.assign(new Error('Сервер недоступний'), { status: res.status }) as AgentError;
  if (!body.ok) throw Object.assign(new Error(body.error?.message ?? res.statusText), { code: body.error?.code, status: res.status, next: body.next }) as AgentError;
  return body.data as T;
}
