import { EntityRepository, LessThan, SqliteRepository, type SqliteWhereBuilder, type SqliteWhereQuery } from '@my-nestjs-kit/sqlite';
import { TelegramNoticeSentEntity } from '../entities/telegram-notice-sent.entity';
import { FindManyTelegramNoticeSentQuery } from '../query/find-many-telegram-notice-sent.query';
import { FindOneTelegramNoticeSentQuery } from '../query/find-one-telegram-notice-sent.query';

@EntityRepository(TelegramNoticeSentEntity)
export class TelegramNoticeSentRepository extends SqliteRepository<
  TelegramNoticeSentEntity,
  FindOneTelegramNoticeSentQuery,
  FindManyTelegramNoticeSentQuery
> {
  protected override _applyWhere(
    where: SqliteWhereBuilder<TelegramNoticeSentEntity>,
    query: SqliteWhereQuery<FindOneTelegramNoticeSentQuery, FindManyTelegramNoticeSentQuery>,
  ): void {
    const { sentBefore, ...rest } = query;
    super._applyWhere(where, rest);
    if (sentBefore !== undefined) where.field('sentAt', LessThan(sentBefore));
  }
}
