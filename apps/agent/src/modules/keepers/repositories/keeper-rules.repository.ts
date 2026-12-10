import { EntityRepository, SqliteRepository } from '@my-nestjs-kit/sqlite';
import { KeeperRuleEntity } from '../entities/keeper-rule.entity';
import { FindManyKeeperRulesQuery } from '../query/find-many-keeper-rules.query';
import { FindOneKeeperRuleQuery } from '../query/find-one-keeper-rule.query';

@EntityRepository(KeeperRuleEntity)
export class KeeperRulesRepository extends SqliteRepository<KeeperRuleEntity, FindOneKeeperRuleQuery, FindManyKeeperRulesQuery> {}
