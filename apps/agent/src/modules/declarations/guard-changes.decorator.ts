import { createCapabilityDecorator } from '@my-nestjs-kit/discovery';
import type { GuardChange } from '@macontrol/contracts';

export const GUARD_CHANGES = 'guard.changes';

/** On the service that owns the change: reversible macOS changes the Guard runs and restores. */
export const GuardChanges = createCapabilityDecorator<readonly GuardChange[]>(GUARD_CHANGES);
