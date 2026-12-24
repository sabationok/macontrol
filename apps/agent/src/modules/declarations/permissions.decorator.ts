import { createCapabilityDecorator } from '@my-nestjs-kit/discovery';
import type { MacPermission } from '@macontrol/contracts';

export const PERMISSIONS = 'permissions';

/** On the service that needs them: the system permissions the module asks for. */
export const Permissions = createCapabilityDecorator<readonly MacPermission[]>(PERMISSIONS);
