import type { SettingDefinition, UiScope } from '@macontrol/contracts';
import { DataSource, Settings, Status, UiModule, type UiModuleOptions } from '../modules/declarations';
import { TRAFFIC_MODULE, type TrafficDataName } from './constants/traffic';

/** Module-scoped wrappers: the module id is spelled once, here. The index reads the general decorators. */
export const TrafficUiModule = (options: Omit<UiModuleOptions, 'id'>) => UiModule({ id: TRAFFIC_MODULE, ...options });
export const TrafficSettings = (defs: readonly SettingDefinition[]) => Settings(TRAFFIC_MODULE, defs);
export const TrafficDataSource = (name: TrafficDataName, scope: UiScope = 'all') => DataSource(`${TRAFFIC_MODULE}.${name}`, { scope });
export const TrafficStatus = () => Status(TRAFFIC_MODULE);
