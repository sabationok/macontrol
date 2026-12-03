import type { StoreKeysPage, StorePrefixDetails, StorePrefixList } from '@macontrol/contracts';

/** Помилка стору з кодом сервера (`StoreErrorCode`), щоб сторінка показала зрозумілий текст. */
export class StoreApiError extends Error {
  constructor(
    readonly code: string | undefined,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as T & { code?: string; message?: string };
  if (!res.ok) throw new StoreApiError(data.code, data.message ?? `HTTP ${res.status}`);
  return data;
}

const at = (prefix: string) => `/api/store/prefixes/${encodeURIComponent(prefix)}`;

/** Клієнт роутів стору для сторінок «Сховище» і «Підключення». Рішень тут немає: усе перевіряє сервер. */
export const storeApi = {
  list: () => call<StorePrefixList>('/api/store/prefixes'),
  create: (name: string, password: string, ttlDays: number) => call<{ name: string }>('/api/store/prefixes', 'POST', { name, password, ttlDays }),
  login: (prefix: string, password: string) => call<{ ok: true }>(`${at(prefix)}/session`, 'POST', { password }),
  logout: (prefix: string) => call<{ ok: true }>(`${at(prefix)}/session`, 'DELETE'),
  details: (prefix: string) => call<StorePrefixDetails>(at(prefix)),
  update: (prefix: string, patch: { ttlDays?: number; password?: string }) => call<StorePrefixDetails>(at(prefix), 'PATCH', patch),
  remove: (prefix: string) => call<{ ok: true }>(at(prefix), 'DELETE'),
  keys: (prefix: string, cursor: string) => call<StoreKeysPage>(`${at(prefix)}/keys?cursor=${encodeURIComponent(cursor)}`),
  revoke: (prefix: string, tokenId: string) => call<{ ok: true }>(`${at(prefix)}/tokens/${encodeURIComponent(tokenId)}`, 'DELETE'),
  authorize: (body: Record<string, unknown>) => call<{ redirect: string }>('/api/store/authorize', 'POST', body),
};

export const DAY_SECONDS = 24 * 3600;

export function formatTtl(seconds: number): string {
  if (seconds === -1) return 'без TTL';
  if (seconds < 0) return '—';
  if (seconds >= DAY_SECONDS) return `${Math.round(seconds / DAY_SECONDS)} дн`;
  if (seconds >= 3600) return `${Math.round(seconds / 3600)} год`;
  return `${Math.max(1, Math.round(seconds / 60))} хв`;
}

export const formatDate = (iso: string) => new Date(iso).toLocaleString('uk-UA', { dateStyle: 'medium', timeStyle: 'short' });
