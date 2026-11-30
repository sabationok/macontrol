import type { TelegramNotificationSource } from '../../telegram/notifications';

/** Події пароля Web UI в Telegram: вкладка «Вхід у Web UI» у Telegram → Сповіщення. */
export const WEB_AUTH_NOTIFICATIONS: TelegramNotificationSource = {
  id: 'web-auth',
  label: 'Вхід у Web UI',
  events: [
    { type: 'password-changed', label: 'Пароль Web UI змінено', icon: { symbol: 'key.fill', tone: 'orange' } },
    { type: 'password-locked', label: 'Забагато хибних спроб пароля', icon: { symbol: 'exclamationmark.shield.fill', tone: 'red' } },
  ],
};
