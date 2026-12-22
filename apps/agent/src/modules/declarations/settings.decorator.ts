import { createCapabilityDecorator } from '@my-nestjs-kit/discovery';
import type { SettingDefinition } from '@macontrol/contracts';

export const SETTINGS = 'settings';

/** Settings built from the owner instance each time they are read (options that depend on live state). */
export type SettingsFactory = (owner: object) => readonly SettingDefinition[];

/**
 * On the service that serves them: the module's settings, stored as `<moduleId>.<key>`. A function receives the decorated
 * instance and is called on every read (the reader exposes `settings` as a getter), for definitions with live options.
 */
export const Settings = createCapabilityDecorator<readonly SettingDefinition[] | SettingsFactory>(SETTINGS);
