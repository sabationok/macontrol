import { EntityRepository, LessThan, MoreThan, SqliteRepository, type SqliteWhereBuilder, type SqliteWhereQuery } from '@my-nestjs-kit/sqlite';
import { LoginFailureEntity } from '../entities/login-failure.entity';
import { FindManyLoginFailuresQuery } from '../query/find-many-login-failures.query';
import { FindOneLoginFailureQuery } from '../query/find-one-login-failure.query';

@EntityRepository(LoginFailureEntity)
export class LoginFailuresRepository extends SqliteRepository<LoginFailureEntity, FindOneLoginFailureQuery, FindManyLoginFailuresQuery> {
  protected override _applyWhere(
    where: SqliteWhereBuilder<LoginFailureEntity>,
    query: SqliteWhereQuery<FindOneLoginFailureQuery, FindManyLoginFailuresQuery>,
  ): void {
    const { failedAfter, failedBefore, ...rest } = query;
    super._applyWhere(where, rest);
    if (failedAfter !== undefined) where.field('failedAt', MoreThan(failedAfter));
    if (failedBefore !== undefined) where.field('failedAt', LessThan(failedBefore));
  }
}
