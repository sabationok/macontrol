import type { GuardChange, SettingDefinition, UiScope } from '@macontrol/contracts';
import type { TelegramNotificationSource } from '../../telegram/notifications';
import { DataSource, GuardChanges, Notifications, Settings, Status, UiModule, type UiModuleOptions } from '../declarations';
import type { SleepDataName } from './constants/sleep-data';

/** Module-scoped wrappers: the module id is spelled once, here. The index reads the general decorators. */
export const SLEEP_ID = 'sleep';

export const SleepUiModule = (options: Omit<UiModuleOptions, 'id'>) => UiModule({ id: SLEEP_ID, ...options });
export const SleepSettings = (defs: readonly SettingDefinition[]) => Settings(SLEEP_ID, defs);
export const SleepNotifications = (declaration: TelegramNotificationSource | readonly TelegramNotificationSource[]) => Notifications(SLEEP_ID, declaration);
export const SleepGuardChanges = (list: readonly GuardChange[]) => GuardChanges(SLEEP_ID, list);
export const SleepDataSource = (name: SleepDataName, scope: UiScope = 'all') => DataSource(`${SLEEP_ID}.${name}`, { scope });
export const SleepStatus = () => Status(SLEEP_ID);
