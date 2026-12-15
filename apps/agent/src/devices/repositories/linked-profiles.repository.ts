import { EntityRepository, SqliteRepository } from '@my-nestjs-kit/sqlite';
import { LinkedProfileEntity } from '../entities/linked-profile.entity';
import { FindManyLinkedProfilesQuery } from '../query/find-many-linked-profiles.query';
import { FindOneLinkedProfileQuery } from '../query/find-one-linked-profile.query';

@EntityRepository(LinkedProfileEntity)
export class LinkedProfilesRepository extends SqliteRepository<LinkedProfileEntity, FindOneLinkedProfileQuery, FindManyLinkedProfilesQuery> {}
