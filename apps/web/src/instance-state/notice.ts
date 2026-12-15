'use client';
import type { UiActionNotice } from '@macontrol/contracts';
import { getInstanceState, setInstanceState } from './instance-state';

/** Ключ instance state для одноразового пояснення: `notice.<id>` (сервер його не знає). */
export const noticeKey = (id: string): string => 'notice.' + id;

/** Показ і відмова пояснення в цьому браузері: моменти (ISO), не прапорці. Пишеться у сховище JSON-рядком. */
export interface NoticeRecord {
  shownAt?: string;
  dismissedAt?: string;
}

/**
 * Стан пояснення в цьому браузері. Старе значення `true` (до політик) — це відмова, давня; не об'єкт → порожній запис.
 */
export function readNotice(id: string): NoticeRecord {
  const raw = getInstanceState(noticeKey(id));
  if (raw === 'true') return { dismissedAt: new Date(0).toISOString() };
  if (typeof raw !== 'string') return {};
  try {
    const value: unknown = JSON.parse(raw);
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as NoticeRecord) : {};
  } catch {
    return {};
  }
}

/** Чи показувати пояснення зараз за його політикою (`always`, `untilDismissed`, `once`, `remindAfter`). */
export function shouldShowNotice(notice: UiActionNotice, now = Date.now()): boolean {
  const { shownAt, dismissedAt } = readNotice(notice.id);
  switch (notice.policy) {
    case 'always':
      return true;
    case 'untilDismissed':
      return !dismissedAt;
    case 'once':
      return !shownAt;
    case 'remindAfter':
      return !dismissedAt || Date.parse(dismissedAt) + (notice.remindAfterMs ?? 0) <= now;
  }
}

export function markNoticeShown(id: string): void {
  const record = { ...readNotice(id), shownAt: new Date().toISOString() };
  setInstanceState(noticeKey(id), JSON.stringify(record));
}

export function dismissNotice(id: string): void {
  const record = { ...readNotice(id), dismissedAt: new Date().toISOString() };
  setInstanceState(noticeKey(id), JSON.stringify(record));
}
