import type { TelegramNotificationSource } from '../../telegram/notifications';
import { MEMORY_MODULE } from './memory';

/** Типи подій «Памʼяті» для месенджерів. */
export const MEMORY_NOTIFICATION = {
  pressureYellow: 'pressureYellow',
  pressureRed: 'pressureRed',
  bigApp: 'bigApp',
  swapFull: 'swapFull',
} as const;

export type MemoryNotificationType = (typeof MEMORY_NOTIFICATION)[keyof typeof MEMORY_NOTIFICATION];

/**
 * Події Памʼяті: модуль лише оголошує їх, а що приймати, вирішує месенджер у своїх «Сповіщеннях» (вкладка
 * «Памʼять»). Сам модуль про Telegram чи інші месенджери не знає.
 */
export const MEMORY_NOTIFICATIONS: TelegramNotificationSource = {
  id: MEMORY_MODULE,
  label: 'Памʼять',
  events: [
    { type: MEMORY_NOTIFICATION.pressureYellow, label: 'Тиск на памʼять жовтий', icon: { symbol: 'exclamationmark.triangle.fill', tone: 'yellow' } },
    { type: MEMORY_NOTIFICATION.pressureRed, label: 'Тиск на памʼять червоний', icon: { symbol: 'exclamationmark.octagon.fill', tone: 'red' } },
    { type: MEMORY_NOTIFICATION.bigApp, label: 'Програма їсть забагато', icon: { symbol: 'memorychip', tone: 'orange' } },
    { type: MEMORY_NOTIFICATION.swapFull, label: 'Своп майже повний', icon: { symbol: 'internaldrive', tone: 'orange' } },
  ],
};
