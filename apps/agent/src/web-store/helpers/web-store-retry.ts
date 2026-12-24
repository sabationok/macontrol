import { WEB_STORE_RATE_LIMIT_RETRY_MS, WEB_STORE_RETRY_STEPS_MS } from '../constants/web-store';
import { OWNER_CODES, WebStoreError } from './web-store-error';

export type WebStoreErrorKind = 'transient' | 'rate-limit' | 'owner';

/** Що мине само (мережа, тайм-аут, 5xx) — повторюємо; помилки власника — ні; `TOO_MANY_ATTEMPTS` — одна спроба пізніше. */
export function classifyWebStoreError(error: unknown): WebStoreErrorKind {
  if (!(error instanceof WebStoreError)) return 'transient';
  if (error.code === 'TOO_MANY_ATTEMPTS') return 'rate-limit';
  if (error.code && OWNER_CODES.has(error.code)) return 'owner';
  return error.code === null || error.status >= 500 ? 'transient' : 'owner';
}

/**
 * Пауза перед наступною спробою, коли `attempt` спроб уже було (0 — перша невдача); null — повторів немає.
 * `of` — скільки спроб усього для цього виду помилки.
 */
export function nextRetry(kind: WebStoreErrorKind, attempt: number): { delayMs: number; attempt: number; of: number } | null {
  if (kind === 'owner') return null;
  if (kind === 'rate-limit') return attempt === 0 ? { delayMs: WEB_STORE_RATE_LIMIT_RETRY_MS, attempt: 1, of: 1 } : null;
  const delayMs = WEB_STORE_RETRY_STEPS_MS[attempt];
  return delayMs === undefined ? null : { delayMs, attempt: attempt + 1, of: WEB_STORE_RETRY_STEPS_MS.length };
}
