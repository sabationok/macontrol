import { UiModule, type UiModuleOptions } from '../modules/declarations';
import { SECURITY_MODULE } from './constants/security';

/** Module-scoped wrapper: the module id is spelled once, here. */
export const SecurityUiModule = (options: Omit<UiModuleOptions, 'id'>) => UiModule({ id: SECURITY_MODULE, ...options });
