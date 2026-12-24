import type { SettingDefinition } from '@macontrol/contracts';
import { Settings, UiModule, type UiModuleOptions } from '../modules/declarations';
import { GUARD_MODULE } from './constants/guard-settings';

/** Module-scoped wrappers: the module id is spelled once, here. */
export const GuardUiModule = (options: Omit<UiModuleOptions, 'id'>) => UiModule({ id: GUARD_MODULE, ...options });
export const GuardSettings = (defs: readonly SettingDefinition[]) => Settings(GUARD_MODULE, defs);
