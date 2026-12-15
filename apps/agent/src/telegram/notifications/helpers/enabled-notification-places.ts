import type { SettingValue } from '@macontrol/contracts';
import type { MessagingPlace } from '../../../modules/types/module-messaging';
import type { TelegramNotificationEvent, TelegramNotificationSource } from '../types/telegram-notification.types';

export function notificationPlaces(source: TelegramNotificationSource, event: TelegramNotificationEvent): MessagingPlace[] {
  return event.places ?? (source.privateOnly || event.privateOnly ? ['chat'] : ['chat', 'topic']);
}

export function notificationDefault(event: TelegramNotificationEvent, place: MessagingPlace): boolean {
  return (event.places ? event.defaults?.[place] : event.default) ?? true;
}

/** A saved switch overrides the default only in places allowed by the manifest. */
export function enabledNotificationPlaces(
  source: TelegramNotificationSource,
  type: string,
  stored: SettingValue | undefined,
): MessagingPlace[] {
  const event = source.events.find((item) => item.type === type);
  if (!event) return [];
  return notificationPlaces(source, event).filter(
    (place) => typeof stored === 'boolean' ? stored : notificationDefault(event, place),
  );
}
