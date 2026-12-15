import type { SettingDefinition, UiOption } from '@macontrol/contracts';
import type { KeeperRuleValue } from '../types/keeper-rule.types';
import { KEEPERS_RULES_PAGE } from './keepers';

export const KEEPERS_NEW_REQUEST_KEY = 'newRequest';
export const KEEPERS_NEW_ASSERTION_KEY = 'newAssertion';
export const KEEPERS_MAX_HOLD_KEY = 'maxHold';

export const KEEPER_RULE_VALUES: readonly KeeperRuleValue[] = ['allow', 'ask', 'deny'];

export const KEEPER_RULE_OPTIONS: UiOption[] = [
  { value: 'allow', label: 'Дозволити' },
  { value: 'ask', label: 'Питати' },
  { value: 'deny', label: 'Заборонити' },
];

/** Хвилини; `unlimited` — без обмеження. */
export const KEEPER_HOLD_OPTIONS: UiOption[] = [
  { value: '30', label: '30 хв' },
  { value: '60', label: '1 год' },
  { value: '120', label: '2 год' },
  { value: '240', label: '4 год' },
  { value: 'unlimited', label: 'Без обмеження' },
];

/** Налаштування Keepers: усі стоять на сторінці «Правила» (`page`), тож «Налаштування» їх не дублюють. */
export const KEEPERS_SETTINGS: SettingDefinition[] = [
  {
    type: 'select',
    key: KEEPERS_NEW_REQUEST_KEY,
    label: 'Запит через MaControl',
    hint: 'Програма з нашим MCP просить потримати Mac',
    icon: { symbol: 'bell.badge', tone: 'orange' },
    default: 'ask',
    options: KEEPER_RULE_OPTIONS,
    page: KEEPERS_RULES_PAGE,
  },
  {
    type: 'select',
    key: KEEPERS_NEW_ASSERTION_KEY,
    label: 'Сам блокує сон',
    hint: 'Без запиту, через macOS',
    icon: { symbol: 'moon.zzz', tone: 'indigo' },
    default: 'allow',
    options: KEEPER_RULE_OPTIONS,
    page: KEEPERS_RULES_PAGE,
  },
  {
    type: 'select',
    key: KEEPERS_MAX_HOLD_KEY,
    label: 'Найдовше тримати',
    hint: 'Скільки MaControl тримає Mac на один дозволений запит',
    icon: { symbol: 'timer', tone: 'accent' },
    default: 120,
    options: KEEPER_HOLD_OPTIONS,
    page: KEEPERS_RULES_PAGE,
  },
];
