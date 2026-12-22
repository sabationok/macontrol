import { Injectable } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { moduleNotificationSources } from '../telegram/notifications/helpers/module-notification-sources';
import type { SettingDefinition } from '@macontrol/contracts';
import { resolveSettingValue } from '../modules/helpers/resolve-setting-value';
import { SettingsService } from '../settings/settings.service';
import { GROUPS_MODULE } from './constants/groups-module';
import { GroupsSettings } from './groups.decorators';
import { GROUPS_COMMANDS_SETTING, GROUPS_DELIVERY_SETTING, GROUPS_FALLBACK_PRIVATE_SETTING, GROUPS_UI_SETTINGS } from './constants/groups-settings';
import { groupsTopicSetting } from './helpers/groups-topic-setting';
import type { GroupTopicSource } from './types/group-topic-row.types';
import type { GroupsDeliveryMode } from './types/groups-delivery.types';

/**
 * Налаштування модуля «Групи» для його ж сервісів і для конектора: ті самі описи, що в маніфесті, і ті самі
 * збережені значення (`groups.<key>`). Ядро груп не може читати їх через ModulesService (той сам залежить від
 * маніфесту груп), тому читає сховище напряму, як Proximity. Запис іде лише через ModulesService.dispatch.
 */
@GroupsSettings((owner) => (owner as GroupsSettingsService).definitions())
@Injectable()
export class GroupsSettingsService {
  constructor(
    private readonly _settings: SettingsService,
    private readonly _moduleRef: ModuleRef,
  ) {}

  /** Усі налаштування модуля: статичні і `topic.<source>` на кожне джерело, що може мати топік. */
  definitions(): SettingDefinition[] {
    return [...GROUPS_UI_SETTINGS, ...this.topicSources().map(groupsTopicSetting)];
  }

  /**
   * Джерела сповіщень, які можуть мати свій топік: усі з реєстру, крім тих, що йдуть лише власнику особисто
   * (`privateOnly`). Джерела читаються з маніфестів.
   */
  topicSources(): GroupTopicSource[] {
    return moduleNotificationSources(this._moduleRef)
      .filter((source) => source.topicTitle === undefined ? !source.privateOnly : source.topicTitle !== null)
      .map((source) => ({ id: source.id, label: source.topicTitle ?? source.label, viaMac: source.viaMac, declared: typeof source.topicTitle === 'string' }));
  }

  delivery(): GroupsDeliveryMode {
    return this._read(GROUPS_DELIVERY_SETTING) as GroupsDeliveryMode;
  }

  /** Чи слати в приватний чат сповіщення, яке не дійшло в групу. */
  fallbackPrivate(): boolean {
    return this._read(GROUPS_FALLBACK_PRIVATE_SETTING) === true;
  }

  /** Чи слухати команди й кнопки в прив'язаній групі. */
  commands(): boolean {
    return this._read(GROUPS_COMMANDS_SETTING) === true;
  }

  /** Чи має джерело свій топік (`topic.<source>`); вимкнено — його сповіщення йдуть у загальну стрічку групи. */
  topicEnabled(source: string): boolean {
    const topic = this.topicSources().find((item) => item.id === source);
    return topic !== undefined && this._read(groupsTopicSetting(topic)) === true;
  }

  private _read(definition: SettingDefinition) {
    return resolveSettingValue(definition, this._settings.get(GROUPS_MODULE, definition.key));
  }
}
