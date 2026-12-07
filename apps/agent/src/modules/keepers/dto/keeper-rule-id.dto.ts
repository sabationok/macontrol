import type { KeeperRuleEntity } from '../entities/keeper-rule.entity';

export class KeeperRuleIdDto implements Pick<KeeperRuleEntity, 'id'> {
  id!: number;
}
