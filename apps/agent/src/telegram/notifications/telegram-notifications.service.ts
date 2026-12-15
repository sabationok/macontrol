import { TELEGRAM_NOTIFICATIONS_PAGE, TELEGRAM_TOPIC_NOTIFICATIONS_PAGE } from '../constants/telegram-pages';
import type { MessagingPlace } from '../../modules/types/module-messaging';
import { Injectable } from '@nestjs/common';
import type { SettingDefinition } from '@macontrol/contracts';
import { ModuleRef } from '@nestjs/core';
import { moduleNotificationSources } from './helpers/module-notification-sources';
import { SettingsService } from '../../settings/settings.service';
import { notificationDefault, notificationPlaces } from './helpers/enabled-notification-places';
import { notificationPlaceSettingKey, telegramNotificationSettingKey } from './helpers/telegram-notification-setting-key';
import type { TelegramNotificationSource } from './types/telegram-notification.types';

/** Id сторінки Telegram → Сповіщення: її перемикачі хост не дублює на «Налаштуваннях». */
export { TELEGRAM_NOTIFICATIONS_PAGE };

/** Налаштування Telegram з декларацій сповіщень у маніфестах. */
@Injectable()
export class TelegramNotificationsService {
  constructor(
    private readonly _moduleRef: ModuleRef,
    private readonly _settings: SettingsService,
  ) {}

  sources(): TelegramNotificationSource[] {
    return moduleNotificationSources(this._moduleRef);
  }

  deliveryPreferences(source: string, type: string) {
    const definition = this.sources().find((item) => item.id === source && item.events.some((event) => event.type === type));
    const event = definition?.events.find((item) => item.type === type);
    if (!definition || !event) return { places: [], privateOnly: false };
    const allowed = notificationPlaces(definition, event);
    return {
      places: allowed.filter((place) => this._stored(source, type, place) ?? notificationDefault(event, place)),
      privateOnly: allowed.length === 1 && allowed[0] === 'chat',
    };
  }

  settings(): SettingDefinition[] {
    return this.sources().flatMap((source) => [
      ...(source.settings ?? []).map((setting): SettingDefinition => ({ ...setting, page: TELEGRAM_NOTIFICATIONS_PAGE })),
      ...source.events.flatMap((event) => notificationPlaces(source, event).map((place): SettingDefinition => ({
        type: 'switch',
        key: notificationPlaceSettingKey(source.id, event.type, place),
        label: event.label,
        icon: event.icon,
        page: place === 'chat' ? TELEGRAM_NOTIFICATIONS_PAGE : TELEGRAM_TOPIC_NOTIFICATIONS_PAGE,
        default: this._legacy(source.id, event.type) ?? notificationDefault(event, place),
      }))),
    ]);
  }

  hints(): Record<string, string> {
    return Object.fromEntries(this.sources().flatMap((source) => source.events.flatMap((event) =>
      notificationPlaces(source, event).map((place) => {
        const defaultValue = notificationDefault(event, place);
        const value = this._stored(source.id, event.type, place) ?? defaultValue;
        const key = notificationPlaceSettingKey(source.id, event.type, place);
        return [key.replaceAll('.', '_'), value === defaultValue ? '' : `Типово: ${defaultValue ? 'увімкнено' : 'вимкнено'}`];
      }),
    )));
  }

  private _stored(source: string, type: string, place: MessagingPlace): boolean | undefined {
    const value = this._settings.get('telegram', notificationPlaceSettingKey(source, type, place));
    return typeof value === 'boolean' ? value : this._legacy(source, type);
  }

  private _legacy(source: string, type: string): boolean | undefined {
    const value = this._settings.get('telegram', telegramNotificationSettingKey(source, type));
    return typeof value === 'boolean' ? value : undefined;
  }

  /** Подію шле скрипт Mac (awake.*, system.*): її перемикач треба переслати в аппку. */
  macSettingKey(settingKey: string): string | undefined {
    for (const source of this.sources()) {
      if (!source.viaMac) continue;
      if (source.settings?.some((setting) => setting.key === settingKey)) return settingKey;
      const event = source.events.find((item) => notificationPlaceSettingKey(source.id, item.type, 'chat') === settingKey);
      if (event) return telegramNotificationSettingKey(source.id, event.type);
    }
    return undefined;
  }
}
