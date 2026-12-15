import type { UiItemEntry } from '@macontrol/contracts';
import type { DataParts } from '../../helpers/data-part';
import { KEEPERS_MODULE } from '../constants/keepers';
import { KEEPER_RULE_OPTIONS } from '../constants/keepers-settings';
import type { KeeperRuleEntity } from '../entities/keeper-rule.entity';
import { keeperHoldLabel } from './keeper-hold-label';

const RULE_TONE = { allow: 'green', ask: 'gray', deny: 'red' } as const;

function ruleComment(rule: KeeperRuleEntity): string {
  const origin = rule.origin === 'request' ? 'з запиту' : 'додано вручну';
  if (rule.rule !== 'allow') return origin;
  const limit = rule.maxHoldMinutes ? keeperHoldLabel(rule.maxHoldMinutes) : 'ліміт з «Нових програм»';
  return `${limit[0].toUpperCase()}${limit.slice(1)} · ${origin}`;
}

function ruleRow(rule: KeeperRuleEntity): UiItemEntry {
  return {
    id: `rule-${rule.id}`,
    title: rule.title,
    icon: { symbol: 'macwindow', tone: RULE_TONE[rule.rule] },
    comment: ruleComment(rule),
    control: { type: 'select', value: rule.rule, options: KEEPER_RULE_OPTIONS, action: { module: KEEPERS_MODULE, name: 'setRule', params: { id: rule.id } } },
    actions: [{ id: 'remove', label: 'Прибрати правило', variant: 'danger', action: { module: KEEPERS_MODULE, name: 'removeRule', params: { id: rule.id } } }],
  };
}

/** Джерело `keepers.rules`: заголовок з лічильником (`title`) і картки правил програм (`items`). */
export function keepersRulesParts(rules: KeeperRuleEntity[]): DataParts {
  return { title: () => ({ title: `Правила програм · ${rules.length}` }), items: () => ({ items: rules.map(ruleRow) }) };
}
