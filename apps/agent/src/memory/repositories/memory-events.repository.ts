import { EntityRepository, LessThan, SqliteRepository, type SqliteWhereBuilder, type SqliteWhereQuery } from '@my-nestjs-kit/sqlite';
import { MemoryEventEntity } from '../entities/memory-event.entity';
import { FindManyMemoryEventsQuery } from '../query/find-many-memory-events.query';
import { FindOneMemoryEventQuery } from '../query/find-one-memory-event.query';

@EntityRepository(MemoryEventEntity)
export class MemoryEventsRepository extends SqliteRepository<MemoryEventEntity, FindOneMemoryEventQuery, FindManyMemoryEventsQuery> {
  protected override _applyWhere(
    where: SqliteWhereBuilder<MemoryEventEntity>,
    query: SqliteWhereQuery<FindOneMemoryEventQuery, FindManyMemoryEventsQuery>,
  ): void {
    const { occurredBefore, ...rest } = query;
    super._applyWhere(where, rest);
    if (occurredBefore !== undefined) where.field('occurredAt', LessThan(occurredBefore));
  }
}
