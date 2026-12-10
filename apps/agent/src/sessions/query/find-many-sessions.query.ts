import { FindManyQueryBase } from '@my-nestjs-kit/sqlite';

export class FindManySessionsQuery extends FindManyQueryBase {
  ended?: boolean;
}
