/**
 * Debug (owner, 2026-12-10): сервер — єдиний журнал. Він пише, що отримав і що надіслав кожному клієнту й каналу, поки
 * сесія Debug увімкнена; клієнти не ведуть журналу, лише повідомляють те, чого сервер не бачить (`debug.client`).
 */

/** Хто клієнт сесії і запису. `all` — сесія на всіх клієнтів. */
export type DebugClientKind = 'web' | 'mac' | 'bot' | 'worker';
export type DebugSessionClient = DebugClientKind | 'all';

/** Канал запису: HTTP, живий потік NDJSON / SSE, сокет аппки, stdin / stdout воркера, Bot API, тунель webhooxy. */
export type DebugChannel = 'http' | 'sse' | 'socket' | 'ipc' | 'bot' | 'webhooxy';

export type DebugDirection = 'in' | 'out';

/** Вид запису. */
export type DebugRecordKind =
  | 'request'
  | 'response'
  | 'state.full'
  | 'state.patch'
  | 'layout.page'
  | 'layout.patch'
  | 'layout.stale'
  | 'action'
  | 'message'
  | 'error'
  | 'client';

/** Заголовок id кореляції: клієнт шле його з запитом, сервер пише в журнал і повертає у відповіді. */
export const DEBUG_CORRELATION_HEADER = 'x-request-id';

/** Модуль і дія, якою клієнт повідомляє те, чого сервер не бачить. */
export const DEBUG_MODULE = 'debug';
export const DEBUG_CLIENT_ACTION = 'client';

/**
 * Що клієнт повідомляє (`params` дії `debug.client`, payload — JSON-рядком): невдала відправка, відповідь з кешу,
 * помилка рендера чи невідомий вузол. Шле лише поки `debug.live.recording.<клієнт>`.
 */
export type DebugClientReportKind = 'send.failed' | 'cache.hit' | 'render.error' | 'node.unknown';

export interface DebugClientReport {
  kind: DebugClientReportKind;
  /** Роут, тип повідомлення, id сторінки чи вузла. */
  name: string;
  correlationId?: string;
  /** Коротко, що сталося. */
  message?: string;
}

/** `debug.live.recording`: чи пише сервер зараз записи цього клієнта (клієнт тоді шле свої `debug.client`). */
export type DebugRecordingLive = Record<DebugClientKind, boolean>;
