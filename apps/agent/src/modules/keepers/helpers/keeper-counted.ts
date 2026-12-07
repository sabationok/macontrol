import { KEEPERS_OWN_PROCESSES } from '../constants/keepers';
import type { KeepersPolicyDto } from '../dto/keepers-policy.dto';
import type { KeeperRuleEntity } from '../entities/keeper-rule.entity';

/** Наш власний процес (helper, аппка) в утриманнях macOS: не стороння програма, її не питаємо і не показуємо. */
export function keeperOwn(process: string): boolean {
  return KEEPERS_OWN_PROCESSES.includes(process);
}

/**
 * Чи MaControl зважає на процес, що сам блокує сон: за правилом програми, без правила — за «Сам блокує сон».
 * «Заборонити» — не зважаємо (Mac для нас вільний); з самим процесом і macOS нічого не робимо.
 */
export function keeperCounted(rule: KeeperRuleEntity | null, policy: KeepersPolicyDto): boolean {
  return (rule?.rule ?? policy.newAssertion) !== 'deny';
}
