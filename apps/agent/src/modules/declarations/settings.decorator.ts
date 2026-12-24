import { createCapabilityDecorator } from '@my-nestjs-kit/discovery';
import type { SettingDefinition } from '@macontrol/contracts';

export const SETTINGS = 'settings';

/** Settings derived from the owner instance and other declarations; built once on the first read, never live data (that is `dict`). */
export type SettingsFactory = (owner: object) => readonly SettingDefinition[];

/**
 * On the service that serves them: the module's settings, stored as `<moduleId>.<key>`. A function receives the decorated
 * instance and is called once, on the first read of the module's `settings`.
 */
export const Settings = createCapabilityDecorator<readonly SettingDefinition[] | SettingsFactory>(SETTINGS);
