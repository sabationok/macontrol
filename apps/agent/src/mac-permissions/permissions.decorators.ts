import { UiModule, type UiModuleOptions } from '../modules/declarations';
import { PERMISSIONS_MODULE } from './constants/permissions';

/** Module-scoped wrapper: the module id is spelled once, here. */
export const PermissionsUiModule = (options: Omit<UiModuleOptions, 'id'>) => UiModule({ id: PERMISSIONS_MODULE, ...options });
