import type { SettingDefinition } from '@macontrol/contracts';
import { Settings, UiModule, type SettingsFactory, type UiModuleOptions } from '../modules/declarations';

export const TELEGRAM_MODULE = 'telegram';

/** Module-scoped wrappers: the module id is spelled once, here. The index reads the general decorators. */
export const TelegramUiModule = (options: Omit<UiModuleOptions, 'id'>) => UiModule({ id: TELEGRAM_MODULE, ...options });
export const TelegramSettings = (defs: readonly SettingDefinition[] | SettingsFactory) => Settings(TELEGRAM_MODULE, defs);
