import { EntityRepository, SqliteRepository } from '@my-nestjs-kit/sqlite';
import { WebClientEntity } from '../entities/web-client.entity';
import { FindManyWebClientsQuery } from '../query/find-many-web-clients.query';
import { FindOneWebClientQuery } from '../query/find-one-web-client.query';

@EntityRepository(WebClientEntity)
export class WebClientsRepository extends SqliteRepository<WebClientEntity, FindOneWebClientQuery, FindManyWebClientsQuery> {}
