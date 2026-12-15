import type { DebugRecordKind } from '@macontrol/contracts';

/** Вид запису за типом повідомлення JSON-рядка (сокет аппки, потік Web UI, воркер, webhooxy). */
export function messageKind(type: unknown): DebugRecordKind {
  switch (type) {
    case 'state.full':
    case 'state.patch':
    case 'layout.page':
    case 'layout.patch':
      return type;
    case 'layout.updated':
    case 'layout.notFound':
      return 'layout.stale';
    case 'event':
    case 'action':
      return 'action';
    case 'error':
      return 'error';
    default:
      return 'message';
  }
}

/** Тип і id кореляції з обʼєкта повідомлення `{ type, data }`, не розбираючи решту. */
export function messageMeta(message: unknown): { type: string; correlationId: string | null } {
  const { type, data } = (message ?? {}) as { type?: unknown; data?: { correlationId?: unknown; id?: unknown } };
  const correlationId = typeof data?.correlationId === 'string' ? data.correlationId : typeof data?.id === 'string' ? data.id : null;
  return { type: typeof type === 'string' ? type : 'unknown', correlationId };
}
