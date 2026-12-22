import type { SettingDefinition, UiScope } from '@macontrol/contracts';
import type { TelegramNotificationSource } from '../telegram/notifications';
import { DataSource, Notifications, Settings, Status, UiModule, type UiModuleOptions } from '../modules/declarations';
import { MEMORY_MODULE, type MemoryDataName } from './constants/memory';

/** Module-scoped wrappers: the module id is spelled once, here. The index reads the general decorators. */
export const MemoryUiModule = (options: Omit<UiModuleOptions, 'id'>) => UiModule({ id: MEMORY_MODULE, ...options });
export const MemorySettings = (defs: readonly SettingDefinition[]) => Settings(MEMORY_MODULE, defs);
export const MemoryNotifications = (declaration: TelegramNotificationSource | readonly TelegramNotificationSource[]) => Notifications(MEMORY_MODULE, declaration);
export const MemoryDataSource = (name: MemoryDataName, scope: UiScope = 'all') => DataSource(`${MEMORY_MODULE}.${name}`, { scope });
export const MemoryStatus = () => Status(MEMORY_MODULE);
