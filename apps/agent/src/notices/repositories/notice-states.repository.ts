import { EntityRepository, SqliteRepository } from '@my-nestjs-kit/sqlite';
import { NoticeStateEntity } from '../entities/notice-state.entity';
import { FindManyNoticeStatesQuery } from '../query/find-many-notice-states.query';
import { FindOneNoticeStateQuery } from '../query/find-one-notice-state.query';

@EntityRepository(NoticeStateEntity)
export class NoticeStatesRepository extends SqliteRepository<NoticeStateEntity, FindOneNoticeStateQuery, FindManyNoticeStatesQuery> {}
