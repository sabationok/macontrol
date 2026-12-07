import type { KeeperRuleEntity } from '../entities/keeper-rule.entity';

/** Нове правило програми або нове значення вже наявного (за `app`). */
export class SaveKeeperRuleDto implements Pick<KeeperRuleEntity, 'app' | 'title' | 'rule' | 'maxHoldMinutes' | 'origin'> {
  app!: KeeperRuleEntity['app'];
  title!: string;
  rule!: KeeperRuleEntity['rule'];
  maxHoldMinutes!: number | null;
  origin!: KeeperRuleEntity['origin'];
}
