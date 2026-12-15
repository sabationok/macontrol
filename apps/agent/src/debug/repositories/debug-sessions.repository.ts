import { EntityRepository, IsNull, MoreThan, SqliteRepository, type SqliteWhereBuilder, type SqliteWhereQuery } from '@my-nestjs-kit/sqlite';
import { DebugSessionEntity } from '../entities/debug-session.entity';
import { FindManyDebugSessionsQuery } from '../query/find-many-debug-sessions.query';
import { FindOneDebugSessionQuery } from '../query/find-one-debug-session.query';

@EntityRepository(DebugSessionEntity)
export class DebugSessionsRepository extends SqliteRepository<DebugSessionEntity, FindOneDebugSessionQuery, FindManyDebugSessionsQuery> {
  protected override _applyWhere(
    where: SqliteWhereBuilder<DebugSessionEntity>,
    query: SqliteWhereQuery<FindOneDebugSessionQuery, FindManyDebugSessionsQuery>,
  ): void {
    const { activeAt, ...rest } = query;
    super._applyWhere(where, rest);
    if (activeAt !== undefined) {
      where.field('stoppedAt', IsNull());
      where.field('endsAt', MoreThan(activeAt));
    }
  }
}
