import type { UiPage } from '@macontrol/contracts';
import type { ModulePagesContext } from '../../types/module-manifest';
import { KEEPERS_MODULE, KEEPERS_RULES_PAGE } from '../constants/keepers';
import { KEEPERS_DATA, keepersDataSource } from '../constants/keepers-data';
import { KEEPER_RULE_OPTIONS, KEEPERS_MAX_HOLD_KEY, KEEPERS_NEW_ASSERTION_KEY, KEEPERS_NEW_REQUEST_KEY } from '../constants/keepers-settings';

/**
 * Keepers → «Правила»: що робити з новими програмами і правила окремих програм. Правила — з джерела `keepers.rules`, сторінка від них не залежить.
 */
export function buildKeepersRulesPage(ctx: ModulePagesContext): UiPage {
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
        data: { source: keepersDataSource(KEEPERS_DATA.rules), query: { part: 'title' } },
        actions: [
          {
            id: 'rules.add',
            label: 'Додати програму',
            icon: { symbol: 'plus', tone: 'accent' },
            variant: 'default',
            action: { module: KEEPERS_MODULE, name: 'addRule' },
            form: {
              title: 'Нове правило',
              submit: 'Додати',
              fields: [
                { name: 'app', label: 'Програма', kind: 'text', placeholder: 'Назва або bundle id', required: true },
                { name: 'rule', label: 'Правило', kind: 'select', options: KEEPER_RULE_OPTIONS, value: 'allow' },
                { name: 'maxHold', label: 'Тримати не довше', kind: 'number', min: 5, max: 1440, step: 5, unit: 'хв', hint: 'Лише для «Дозволити»; порожньо — як у «Нових програмах»' },
              ],
            },
          },
        ],
        footer:
          'Дозволити — тримає без питань у межах ліміту. Питати — запит щоразу. Заборонити — MaControl відмовляє в запиті і не зважає на програму; з самою програмою і macOS нічого не робить.',
        children: [
          { id: 'rules.list', type: 'items', items: [], empty: 'Правил немає', data: { source: keepersDataSource(KEEPERS_DATA.rules), query: { part: 'items' } } },
        ],
      },
    ],
  };
}
