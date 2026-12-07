import type { KeeperRuleValue } from '../types/keeper-rule.types';

/** Налаштування «Нові програми» на момент рішення: сервіси Keepers читають їх від викликача, а не з реєстру модулів. */
export class KeepersPolicyDto {
  newRequest!: KeeperRuleValue;
  newAssertion!: KeeperRuleValue;
  /** Хвилини; 0 — без обмеження. */
  maxHoldMinutes!: number;
}
