import { createMethodCapability } from '@my-nestjs-kit/discovery';

export const STATUS = 'status';

/** On a method `(ctx) => StatusFields | null`: the module's fields in /status, keyed by module id. */
export const Status = createMethodCapability(STATUS);
