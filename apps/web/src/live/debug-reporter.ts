import { DEBUG_CLIENT_ACTION, DEBUG_MODULE, readStatePath, type AppState, type DebugClientReport, type UiEvent } from '@macontrol/contracts';

/** Скільки звітів чекає відправки; більше — нові відкидаються (сервер усе одно бачить свою половину). */
const QUEUE_MAX = 50;
/** Шлях у стейті: чи сервер зараз записує цей клієнт. */
const RECORDING_PATH = 'debug.live.recording.web';

let recording = false;
let sender: ((event: UiEvent) => Promise<void>) | null = null;
const queue: DebugClientReport[] = [];
let flushing = false;
/** Звіт саме зараз у дорозі: збій його відправки — не новий звіт (інакше офлайн крутився б по колу). */
let sendingReport = false;

/**
 * Звітник Debug у транспорті Web UI (owner, 2026-12-10): журнал веде сервер, клієнт лише доповідає те, чого сервер не
 * бачить (не надіслалось, відповідь з кешу, вузол не намалювався), і лише поки сервер записує веб.
 * Свій журнал клієнт не тримає.
 */
export function syncDebugRecording(state: AppState | undefined): void {
  recording = readStatePath(state, RECORDING_PATH) === true;
  if (!recording) queue.length = 0;
}

/** Хто шле звіт (`POST /api/ui/events` того самого джерела); null — немає зʼєднання. */
export function setDebugSender(send: ((event: UiEvent) => Promise<void>) | null): void {
  sender = send;
}

/** Id кореляції запиту чи дії: сервер пише його в журнал і повертає в `x-request-id`. */
export function newCorrelationId(): string {
  return `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function reportDebug(report: DebugClientReport): void {
  if (!recording || !sender || sendingReport || queue.length >= QUEUE_MAX) return;
  queue.push(report);
  void flush();
}

async function flush() {
  if (flushing) return;
  flushing = true;
  try {
    while (queue.length && sender && recording) {
      const report = queue.shift()!;
      const params: Record<string, string> = { kind: report.kind, name: report.name };
      if (report.correlationId) params.correlationId = report.correlationId;
      if (report.message) params.message = report.message;
      sendingReport = true;
      const sent = await sender({ type: 'action', action: { module: DEBUG_MODULE, name: DEBUG_CLIENT_ACTION, params } }).then(
        () => true,
        () => false,
      );
      sendingReport = false;
      // Не дійшло — звʼязку немає: решту черги відкладаємо до наступного звіту, а не крутимо цикл.
      if (!sent) break;
    }
  } finally {
    flushing = false;
  }
}
