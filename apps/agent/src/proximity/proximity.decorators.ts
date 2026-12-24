import type { SettingDefinition } from '@macontrol/contracts';
import { Settings, Status, UiModule, type SettingsFactory, type UiModuleOptions } from '../modules/declarations';
import { PROXIMITY_MODULE } from './constants/proximity-settings';

/** Module-scoped wrappers: the module id is spelled once, here. */
export const ProximityUiModule = (options: Omit<UiModuleOptions, 'id'>) => UiModule({ id: PROXIMITY_MODULE, ...options });
/** Static definitions, or a function of the service instance for options that depend on live state. */
export const ProximitySettings = (defs: readonly SettingDefinition[] | SettingsFactory) => Settings(PROXIMITY_MODULE, defs);
export const ProximityStatus = () => Status(PROXIMITY_MODULE);
