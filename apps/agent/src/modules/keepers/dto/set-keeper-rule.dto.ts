import type { KeeperRuleEntity } from '../entities/keeper-rule.entity';

/** Новий вибір у рядку правила. */
export class SetKeeperRuleDto implements Pick<KeeperRuleEntity, 'id' | 'rule'> {
  id!: number;
  rule!: KeeperRuleEntity['rule'];
}
