import type { MacPermission, SettingDefinition } from '@macontrol/contracts';
import type { TelegramNotificationSource } from '../../telegram/notifications';
import { Notifications, Permissions, Settings, Status, UiModule, type UiModuleOptions } from '../declarations';

/** Module-scoped wrappers: the module id is spelled once, here (`system`; its state branch is `mac`). */
export const MAC_ID = 'system';

export const MacUiModule = (options: Omit<UiModuleOptions, 'id'>) => UiModule({ id: MAC_ID, ...options });
export const MacSettings = (defs: readonly SettingDefinition[]) => Settings(MAC_ID, defs);
export const MacPermissions = (list: readonly MacPermission[]) => Permissions(MAC_ID, list);
export const MacNotifications = (declaration: TelegramNotificationSource | readonly TelegramNotificationSource[]) => Notifications(MAC_ID, declaration);
export const MacStatus = () => Status(MAC_ID);
