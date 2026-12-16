/**
 * Канонічний ключ запиту даних `source?query`: за ним клієнт зіставляє відповідь `data` з запитом
 * (відповідь повертає `query`). Дзеркало на Mac: `apps/mac/Sources/Store/DataRequest.swift`.
 * Обидва перевіряються спільними векторами `fixtures/data-request-key.json`.
 */
export type DataKeyScalar = string | number | boolean;

const UNRESERVED = /[A-Za-z0-9\-._]/;

function escape(text: string): string {
  let out = '';
  for (const byte of new TextEncoder().encode(text)) {
    const ch = String.fromCharCode(byte);
    out += byte < 128 && UNRESERVED.test(ch) ? ch : `%${byte.toString(16).toUpperCase().padStart(2, '0')}`;
  }
  return out;
}

function canonical(value: DataKeyScalar): string {
  if (typeof value === 'number') return value === 0 ? '0' : String(value);
  if (typeof value === 'boolean') return String(value);
  // Рядок "1" має інший ключ, ніж число 1.
  const numeric = value.trim() !== '' && Number.isFinite(Number(value));
  return value === 'true' || value === 'false' || numeric ? `~${escape(value)}` : escape(value);
}

export function dataRequestKey(source: string, query: Record<string, DataKeyScalar>): string {
  const pairs = Object.keys(query).sort().map((name) => `${escape(name)}=${canonical(query[name]!)}`);
  return `${escape(source)}?${pairs.join('&')}`;
}
