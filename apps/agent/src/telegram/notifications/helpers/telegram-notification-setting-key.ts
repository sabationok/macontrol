import type { MessagingPlace } from '../../../modules/types/module-messaging';

/** Ключ перемикача події в модулі telegram. Ключі старі (`events.relay.status`), тож збережені значення лишаються. */
export function telegramNotificationSettingKey(source: string, type: string): string {
  return `events.${source}.${type}`;
}

export function notificationPlaceSettingKey(source: string, type: string, place: MessagingPlace): string {
  return `${telegramNotificationSettingKey(source, type)}.${place}`;
}
