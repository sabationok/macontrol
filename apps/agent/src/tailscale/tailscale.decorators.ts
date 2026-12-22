import type { SettingDefinition } from '@macontrol/contracts';
import type { TelegramNotificationSource } from '../telegram/notifications';
import { Notifications, Proxies, Settings, Status, UiModule, type ProxiesFactory, type UiModuleOptions } from '../modules/declarations';
import { TAILSCALE_MODULE } from './constants/tailscale-settings';

/** Module-scoped wrappers: the module id is spelled once, here. */
export const TailscaleUiModule = (options: Omit<UiModuleOptions, 'id'>) => UiModule({ id: TAILSCALE_MODULE, ...options });
export const TailscaleSettings = (defs: readonly SettingDefinition[]) => Settings(TAILSCALE_MODULE, defs);
export const TailscaleNotifications = (declaration: TelegramNotificationSource | readonly TelegramNotificationSource[]) => Notifications(TAILSCALE_MODULE, declaration);
/** A function of the service instance: the proxy's `status()` reads the service's state. */
export const TailscaleProxies = (factory: ProxiesFactory) => Proxies(TAILSCALE_MODULE, factory);
export const TailscaleStatus = () => Status(TAILSCALE_MODULE);
