import { FindManyQueryBase } from '@my-nestjs-kit/sqlite';

export class FindManyDebugSessionsQuery extends FindManyQueryBase {
  /** Лише не зупинені і з `endsAt` пізніше цього часу. */
  activeAt?: string;
}
