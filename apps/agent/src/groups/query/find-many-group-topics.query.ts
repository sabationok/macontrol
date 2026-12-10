import { FindManyQueryBase } from '@my-nestjs-kit/sqlite';

export class FindManyGroupTopicsQuery extends FindManyQueryBase {
  groupId?: number;
  source?: string;
  closed?: boolean;
}
