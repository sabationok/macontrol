import type { TelegramNotificationSource } from '../../../telegram/notifications';
import { KEEPERS_MODULE } from './keepers';

export const KEEPERS_NOTIFICATION = {
  request: 'request',
  expired: 'expired',
} as const;

/** Події Keepers: модуль лише оголошує їх, що приймати — вирішує месенджер у своїх «Сповіщеннях». */
export const KEEPERS_NOTIFICATIONS: TelegramNotificationSource = {
  id: KEEPERS_MODULE,
  label: 'Keepers',
  events: [
    { type: KEEPERS_NOTIFICATION.request, label: 'Програма просить тримати Mac', icon: { symbol: 'bell.badge', tone: 'orange' } },
    { type: KEEPERS_NOTIFICATION.expired, label: 'Вийшов час утримання', icon: { symbol: 'timer', tone: 'gray' } },
  ],
};
