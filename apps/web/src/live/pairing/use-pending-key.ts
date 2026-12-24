'use client';
import { readStatePath } from '@macontrol/contracts';
import { useStateSelector } from '@/sdui/app-state-store';
import { PENDING_PATH } from './approvals-api';

/** Id запитів, що чекають, одним рядком: компонент оновлюється лише коли набір змінився. */
export function usePendingKey(): string {
  return useStateSelector((state) => {
    const ids = state ? readStatePath(state, PENDING_PATH) : undefined;
    return Array.isArray(ids) ? ids.join(',') : '';
  });
}
