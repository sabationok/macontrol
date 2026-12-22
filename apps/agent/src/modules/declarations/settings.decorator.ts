import { createCapabilityDecorator } from '@my-nestjs-kit/discovery';
import type { SettingDefinition } from '@macontrol/contracts';

export const SETTINGS = 'settings';

/** On the service that serves them: the module's settings, stored as `<moduleId>.<key>`. */
export const Settings = createCapabilityDecorator<readonly SettingDefinition[]>(SETTINGS);
