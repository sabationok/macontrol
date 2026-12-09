import { EntityRepository, SqliteRepository } from '@my-nestjs-kit/sqlite';
import { TrafficAppLimitEntity } from '../entities/traffic-app-limit.entity';
import { FindManyTrafficAppLimitsQuery } from '../query/find-many-traffic-app-limits.query';
import { FindOneTrafficAppLimitQuery } from '../query/find-one-traffic-app-limit.query';

@EntityRepository(TrafficAppLimitEntity)
export class TrafficAppLimitsRepository extends SqliteRepository<TrafficAppLimitEntity, FindOneTrafficAppLimitQuery, FindManyTrafficAppLimitsQuery> {}
