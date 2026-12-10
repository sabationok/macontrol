import { FindManyQueryBase, type FindValue } from '@my-nestjs-kit/sqlite';

export class FindManyLogsQuery extends FindManyQueryBase {
  at?: FindValue<string>;
}
