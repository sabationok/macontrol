import type { SettingDefinition, UiScope } from '@macontrol/contracts';
import type { NotificationsValue } from '../declarations';
import { DataSource, Notifications, Settings, Status, UiModule, type UiModuleOptions } from '../declarations';
import type { BotDataName } from './constants/bot-data';

export const BOT_MODULE = 'bot';

/** Module-scoped wrappers: the module id is spelled once, here. The index reads the general decorators. */
export const BotUiModule = (options: Omit<UiModuleOptions, 'id'>) => UiModule({ id: BOT_MODULE, ...options });
export const BotSettings = (defs: readonly SettingDefinition[]) => Settings(BOT_MODULE, defs);
export const BotNotifications = (declaration: NotificationsValue) => Notifications(BOT_MODULE, declaration);
export const BotDataSource = (name: BotDataName, scope: UiScope = 'all') => DataSource(`${BOT_MODULE}.${name}`, { scope });
export const BotStatus = () => Status(BOT_MODULE);
