import { FindManyQueryBase } from '@my-nestjs-kit/sqlite';

export class FindManySleepTimersQuery extends FindManyQueryBase {
  ended?: boolean;
}
