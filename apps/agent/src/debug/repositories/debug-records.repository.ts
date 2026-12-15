import { EntityRepository, LessThan, SqliteRepository, type SqliteWhereBuilder, type SqliteWhereQuery } from '@my-nestjs-kit/sqlite';
import { DebugRecordEntity } from '../entities/debug-record.entity';
import { FindManyDebugRecordsQuery } from '../query/find-many-debug-records.query';
import { FindOneDebugRecordQuery } from '../query/find-one-debug-record.query';

@EntityRepository(DebugRecordEntity)
export class DebugRecordsRepository extends SqliteRepository<DebugRecordEntity, FindOneDebugRecordQuery, FindManyDebugRecordsQuery> {
  protected override _applyWhere(
    where: SqliteWhereBuilder<DebugRecordEntity>,
    query: SqliteWhereQuery<FindOneDebugRecordQuery, FindManyDebugRecordsQuery>,
  ): void {
    const { atBefore, ...rest } = query;
    super._applyWhere(where, rest);
    if (atBefore !== undefined) where.field('at', LessThan(atBefore));
  }
}
