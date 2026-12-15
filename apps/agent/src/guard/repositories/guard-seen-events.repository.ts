import { EntityRepository, SqliteRepository } from '@my-nestjs-kit/sqlite';
import { GuardSeenEventEntity } from '../entities/guard-seen-event.entity';
import { FindManyGuardSeenEventsQuery } from '../query/find-many-guard-seen-events.query';
import { FindOneGuardSeenEventQuery } from '../query/find-one-guard-seen-event.query';

@EntityRepository(GuardSeenEventEntity)
export class GuardSeenEventsRepository extends SqliteRepository<GuardSeenEventEntity, FindOneGuardSeenEventQuery, FindManyGuardSeenEventsQuery> {}
