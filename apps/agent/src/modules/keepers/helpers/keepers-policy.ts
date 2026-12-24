import { settingNumber } from '../../helpers/setting-codec';
import type { ModuleContext } from '../../types/module-manifest';
import { KEEPERS_MAX_HOLD_KEY, KEEPERS_NEW_ASSERTION_KEY, KEEPERS_NEW_REQUEST_KEY } from '../constants/keepers-settings';
import type { KeepersPolicyDto } from '../dto/keepers-policy.dto';
import type { KeeperRuleValue } from '../types/keeper-rule.types';

/** «Нові програми» з налаштувань модуля. */
export function keepersPolicy(ctx: ModuleContext): KeepersPolicyDto {
  return {
    newRequest: ctx.setting<string>(KEEPERS_NEW_REQUEST_KEY) as KeeperRuleValue,
    newAssertion: ctx.setting<string>(KEEPERS_NEW_ASSERTION_KEY) as KeeperRuleValue,
    maxHoldMinutes: settingNumber(ctx.setting<number | 'unlimited'>(KEEPERS_MAX_HOLD_KEY)) ?? 0,
  };
}
