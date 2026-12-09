import { EntityRepository, LessThan, SqliteRepository, type SqliteWhereBuilder, type SqliteWhereQuery } from '@my-nestjs-kit/sqlite';
import { KeeperRequestEntity } from '../entities/keeper-request.entity';
import { FindManyKeeperRequestsQuery } from '../query/find-many-keeper-requests.query';
import { FindOneKeeperRequestQuery } from '../query/find-one-keeper-request.query';

@EntityRepository(KeeperRequestEntity)
export class KeeperRequestsRepository extends SqliteRepository<KeeperRequestEntity, FindOneKeeperRequestQuery, FindManyKeeperRequestsQuery> {
  protected override _applyWhere(
    where: SqliteWhereBuilder<KeeperRequestEntity>,
    query: SqliteWhereQuery<FindOneKeeperRequestQuery, FindManyKeeperRequestsQuery>,
  ): void {
    const { holdUntilBefore, ...rest } = query as FindManyKeeperRequestsQuery;
    super._applyWhere(where, rest);
    if (holdUntilBefore !== undefined) where.field('holdUntil', LessThan(holdUntilBefore));
  }
}
