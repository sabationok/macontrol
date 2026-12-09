import { defineProps } from '@macontrol/contracts';
import type { LiveValue, UiItemEntry, UiItems, UiPage, UiSection } from '@macontrol/contracts';
import type { ModuleContext } from '../../types/mac-module';
import { KEEPERS_MODULE, KEEPERS_RULES_PAGE } from '../constants/keepers';
import { KEEPER_RULE_OPTIONS, KEEPERS_MAX_HOLD_KEY, KEEPERS_NEW_ASSERTION_KEY, KEEPERS_NEW_REQUEST_KEY } from '../constants/keepers-settings';
import type { KeeperRuleEntity } from '../entities/keeper-rule.entity';
import { keeperHoldLabel } from '../helpers/keeper-hold-label';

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

/** `live.keepers.rules`: заголовок з лічильником і картки правил програм. */
export function keepersRulesLive(rules: KeeperRuleEntity[]): Record<string, LiveValue> {
  return { title: `Правила програм · ${rules.length}`, items: rules.map(ruleRow) };
}

/**
 * Keepers → «Правила»: що робити з новими програмами і правила окремих програм. Правила — з `live.keepers.rules`
 * (`keepersRulesLive`), сторінка від них не залежить.
 */
export function buildKeepersRulesPage(ctx: ModuleContext): UiPage {
  return {
    id: KEEPERS_RULES_PAGE,
    module: KEEPERS_MODULE,
    title: 'Правила',
    icon: { symbol: 'list.bullet.rectangle', tone: 'orange' },
    group: 'modules',
    children: [
      {
        id: 'defaults',
        type: 'section',
        title: 'Нові програми',
        footer:
          'Що робити, коли програма вперше просить тримати Mac без сну або macOS бачить новий процес, що блокує сон. «Найдовше тримати» — скільки MaControl тримає Mac на один дозволений запит; потім утримання кінчається.',
        children: [ctx.settingNode(KEEPERS_NEW_REQUEST_KEY), ctx.settingNode(KEEPERS_NEW_ASSERTION_KEY), ctx.settingNode(KEEPERS_MAX_HOLD_KEY)],
      },
      {
        id: 'rules',
        type: 'section',
        title: 'Правила програм',
        bind: defineProps<UiSection>({ title: `live.${KEEPERS_MODULE}.rules.title` }),
        actions: [
          {
            id: 'add-rule',
            label: 'Додати програму',
            icon: { symbol: 'plus', tone: 'accent' },
            variant: 'default',
            action: { module: KEEPERS_MODULE, name: 'addRule' },
            form: {
              title: 'Нове правило',
              submit: 'Додати',
              fields: [
                { name: 'app', label: 'Програма', kind: 'text', placeholder: 'Назва або bundle id', hint: 'Як у «Моніторі активності»: zoom.us, Google Chrome', required: true },
                { name: 'rule', label: 'Правило', kind: 'select', options: KEEPER_RULE_OPTIONS, value: 'allow' },
                { name: 'maxHold', label: 'Тримати не довше', kind: 'number', min: 5, max: 1440, step: 5, unit: 'хв', hint: 'Лише для «Дозволити»; порожньо — як у «Нових програмах»' },
              ],
            },
          },
        ],
        footer:
          'Дозволити — тримає без питань у межах ліміту. Питати — запит щоразу. Заборонити — MaControl відмовляє в запиті і не зважає на програму; з самою програмою і macOS нічого не робить.',
        children: [
          { id: 'rules-list', type: 'items', items: [], empty: 'Правил немає', bind: defineProps<UiItems>({ items: `live.${KEEPERS_MODULE}.rules.items` }) },
        ],
      },
    ],
  };
}
