import { Status, UiModule, type UiModuleOptions } from '../declarations';

/** Module-scoped wrappers: the module id is spelled once, here. */
export const MEDIA_ID = 'media';

export const MediaUiModule = (options: Omit<UiModuleOptions, 'id'>) => UiModule({ id: MEDIA_ID, ...options });
export const MediaStatus = () => Status(MEDIA_ID);
