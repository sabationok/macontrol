import type { GuardChange, MacPermission, SettingDefinition, UiScope } from '@macontrol/contracts';
import type { TelegramNotificationSource } from '../../telegram/notifications';
import { DataSource, GuardChanges, Messaging, Notifications, Permissions, Settings, Status, UiModule, type UiModuleOptions } from '../declarations';
import type { ModuleMessaging } from '../types/module-messaging';
import type { AwakeDataName } from './constants/awake-data';

/** Module-scoped wrappers: the module id is spelled once, here. The index reads the general decorators. */
export const AWAKE_ID = 'awake';

export const AwakeUiModule = (options: Omit<UiModuleOptions, 'id'>) => UiModule({ id: AWAKE_ID, ...options });
export const AwakeSettings = (defs: readonly SettingDefinition[]) => Settings(AWAKE_ID, defs);
export const AwakePermissions = (list: readonly MacPermission[]) => Permissions(AWAKE_ID, list);
export const AwakeMessaging = (declaration: ModuleMessaging) => Messaging(AWAKE_ID, declaration);
export const AwakeNotifications = (declaration: TelegramNotificationSource | readonly TelegramNotificationSource[]) => Notifications(AWAKE_ID, declaration);
export const AwakeGuardChanges = (list: readonly GuardChange[]) => GuardChanges(AWAKE_ID, list);
export const AwakeDataSource = (name: AwakeDataName, scope: UiScope = 'all') => DataSource(`${AWAKE_ID}.${name}`, { scope });
export const AwakeStatus = () => Status(AWAKE_ID);
