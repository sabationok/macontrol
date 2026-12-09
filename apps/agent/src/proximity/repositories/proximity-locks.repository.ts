import { EntityRepository, LessThan, MoreThan, SqliteRepository, type SqliteWhereBuilder, type SqliteWhereQuery } from '@my-nestjs-kit/sqlite';
import { ProximityLockEntity } from '../entities/proximity-lock.entity';
import { FindManyProximityLocksQuery } from '../query/find-many-proximity-locks.query';
import { FindOneProximityLockQuery } from '../query/find-one-proximity-lock.query';

@EntityRepository(ProximityLockEntity)
export class ProximityLocksRepository extends SqliteRepository<ProximityLockEntity, FindOneProximityLockQuery, FindManyProximityLocksQuery> {
  protected override _applyWhere(
    where: SqliteWhereBuilder<ProximityLockEntity>,
    query: SqliteWhereQuery<FindOneProximityLockQuery, FindManyProximityLocksQuery>,
  ): void {
    const { lockedAfter, lockedBefore, ...rest } = query;
    super._applyWhere(where, rest);
    if (lockedAfter !== undefined) where.field('lockedAt', MoreThan(lockedAfter));
    if (lockedBefore !== undefined) where.field('lockedAt', LessThan(lockedBefore));
  }
}
