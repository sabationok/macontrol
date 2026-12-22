import type { SettingDefinition } from '@macontrol/contracts';
import { Notifications, Proxies, Settings, Status, UiModule, type NotificationsFactory, type ProxiesFactory, type UiModuleOptions } from '../modules/declarations';

/** The id stays `relay`: saved settings (`relay.enabled`) and the /relay command depend on it. */
export const RELAY_ID = 'relay';

/** Module-scoped wrappers: the module id is spelled once, here. */
export const RelayUiModule = (options: Omit<UiModuleOptions, 'id'>) => UiModule({ id: RELAY_ID, ...options });
export const RelaySettings = (defs: readonly SettingDefinition[]) => Settings(RELAY_ID, defs);
export const RelayNotifications = (factory: NotificationsFactory) => Notifications(RELAY_ID, factory);
export const RelayProxies = (factory: ProxiesFactory) => Proxies(RELAY_ID, factory);
export const RelayStatus = () => Status(RELAY_ID);
