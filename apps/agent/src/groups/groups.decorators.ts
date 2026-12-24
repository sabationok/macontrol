import type { SettingDefinition } from '@macontrol/contracts';
import { Notifications, Settings, Status, UiModule, type NotificationsValue, type SettingsFactory, type UiModuleOptions } from '../modules/declarations';
import { GROUPS_MODULE } from './constants/groups-module';

/** Module-scoped wrappers: the module id is spelled once, here. The index reads the general decorators. */
export const GroupsUiModule = (options: Omit<UiModuleOptions, 'id'>) => UiModule({ id: GROUPS_MODULE, ...options });
export const GroupsSettings = (defs: readonly SettingDefinition[] | SettingsFactory) => Settings(GROUPS_MODULE, defs);
export const GroupsNotifications = (declaration: NotificationsValue) => Notifications(GROUPS_MODULE, declaration);
export const GroupsStatus = () => Status(GROUPS_MODULE);
