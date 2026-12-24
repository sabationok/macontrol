import type { NotificationsValue } from '../modules/declarations';
import { Notifications, UiModule, type UiModuleOptions } from '../modules/declarations';
import { WEB_UI_MODULE } from './constants/web-ui';

/** Module-scoped wrappers: the module id is spelled once, here. The index reads the general decorators. */
export const WebUiUiModule = (options: Omit<UiModuleOptions, 'id'>) => UiModule({ id: WEB_UI_MODULE, ...options });
export const WebUiNotifications = (declaration: NotificationsValue) => Notifications(WEB_UI_MODULE, declaration);
