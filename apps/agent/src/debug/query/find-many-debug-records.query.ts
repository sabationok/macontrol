import { FindManyQueryBase } from '@my-nestjs-kit/sqlite';

export class FindManyDebugRecordsQuery extends FindManyQueryBase {
  sessionId?: number;
  /** Записи, раніші за цей час (чистка). */
  atBefore?: string;
}
