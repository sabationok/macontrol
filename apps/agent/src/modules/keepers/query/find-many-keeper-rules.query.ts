import { FindManyQueryBase } from '@my-nestjs-kit/sqlite';
import type { KeeperRuleValue } from '../types/keeper-rule.types';

export class FindManyKeeperRulesQuery extends FindManyQueryBase {
  rule?: KeeperRuleValue;
}
