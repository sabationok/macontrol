import { createCapabilityDecorator } from '@my-nestjs-kit/discovery';
import type { TelegramNotificationSource } from '../../telegram/notifications';
import type { ModuleMessaging } from '../types/module-messaging';

export const MESSAGING = 'messaging';
export const NOTIFICATIONS = 'notifications';

/** On the service that sends: events, commands and topic the module offers to message channels. */
export const Messaging = createCapabilityDecorator<ModuleMessaging>(MESSAGING);

/** @deprecated TODO(cleanup): D8 — removed when every module declares messaging. */
export const Notifications = createCapabilityDecorator<TelegramNotificationSource | readonly TelegramNotificationSource[]>(NOTIFICATIONS);
