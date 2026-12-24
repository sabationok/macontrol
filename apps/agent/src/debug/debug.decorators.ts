import type { UiScope } from '@macontrol/contracts';
import { DataSource, UiModule, type UiModuleOptions } from '../modules/declarations';
import { DEBUG_MODULE } from './constants/debug';
import type { DebugDataName } from './constants/debug-data';

/** Module-scoped wrappers: the module id is spelled once, here. The index reads the general decorators. */
export const DebugUiModule = (options: Omit<UiModuleOptions, 'id'>) => UiModule({ id: DEBUG_MODULE, ...options });
export const DebugDataSource = (name: DebugDataName, scope: UiScope = 'all') => DataSource(`${DEBUG_MODULE}.${name}`, { scope });
