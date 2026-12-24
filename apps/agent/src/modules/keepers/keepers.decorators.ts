import type { SettingDefinition, UiScope } from '@macontrol/contracts';
import type { TelegramNotificationSource } from '../../telegram/notifications';
import { DataSource, Notifications, Settings, Status, UiModule, type UiModuleOptions } from '../declarations';
import { KEEPERS_MODULE } from './constants/keepers';
import type { KeepersDataName } from './constants/keepers-data';

/** Module-scoped wrappers: the module id is spelled once, here. The index reads the general decorators. */
export const KeepersUiModule = (options: Omit<UiModuleOptions, 'id'>) => UiModule({ id: KEEPERS_MODULE, ...options });
export const KeepersSettings = (defs: readonly SettingDefinition[]) => Settings(KEEPERS_MODULE, defs);
export const KeepersNotifications = (declaration: TelegramNotificationSource | readonly TelegramNotificationSource[]) => Notifications(KEEPERS_MODULE, declaration);
export const KeepersDataSource = (name: KeepersDataName, scope: UiScope = 'all') => DataSource(`${KEEPERS_MODULE}.${name}`, { scope });
export const KeepersStatus = () => Status(KEEPERS_MODULE);
