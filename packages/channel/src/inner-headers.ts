import { CHANNEL_INNER_HEADERS, SESSION_HEADER } from './constants.js';

const allowedHeaders = new Set<string>(CHANNEL_INNER_HEADERS);

export function pickInnerHeaders(h: Record<string, unknown> | undefined): { headers: Record<string, string>; session: string | null } {
  const headers: Record<string, string> = {};
  let session: string | null = null;
  for (const [name, value] of Object.entries(h ?? {})) {
    if (typeof value !== 'string') continue;
    const header = name.toLowerCase();
    if (header === SESSION_HEADER) {
      session = value;
    } else if (allowedHeaders.has(header)) {
      headers[header] = value;
    }
  }
  return { headers, session };
}
