// TODO(cleanup): видалити, коли сторінка «Програми» в Keepers прийде з агента.
import type { UiMenuItem, UiNode, UiOption, UiPage } from '@macontrol/contracts';
import { accepted, at, hhmm, type MockModule } from '../mock-module';

const answer = (app: string): UiMenuItem[] => [
  { id: 'allow', label: 'Дозволити', variant: 'accent', action: { module: 'keepers', name: 'allow', params: { app } } },
  { id: 'deny', label: 'Відхилити', variant: 'default', action: { module: 'keepers', name: 'deny', params: { app } } },
];

const RULE_OPTIONS: UiOption[] = [
  { value: 'allow', label: 'Дозволити' },
  { value: 'ask', label: 'Питати' },
  { value: 'deny', label: 'Заборонити' },
];

const HOLD_OPTIONS: UiOption[] = [
  { value: '30', label: '30 хв' },
  { value: '60', label: '1 год' },
  { value: '120', label: '2 год' },
  { value: '240', label: '4 год' },
  { value: '0', label: 'Без обмеження' },
];

/** Рядок ручного правила: вибір пише налаштування `rule.<app>`, «⋯» — прибрати правило. */
function rule(app: string, title: string, value: string, comment: string): UiNode {
  return {
    id: `rule-${app}`,
    type: 'item',
    title,
    icon: { symbol: 'macwindow', tone: value === 'deny' ? 'red' : value === 'allow' ? 'green' : 'gray' },
    comment,
    control: { type: 'select', value, options: RULE_OPTIONS, setting: { module: 'keepers', key: `rule.${app}` } },
    actions: [{ id: 'remove', label: 'Прибрати правило', variant: 'danger', action: { module: 'keepers', name: 'removeRule', params: { app } } }],
  };
}

/** Keepers: нова сторінка «Правила» — ручні правила: хто може тримати Mac без сну, хто ні, і що робити з новими. */
const rulesPage = (): UiPage => ({
  id: 'keepers-rules',
  module: 'keepers',
  title: 'Правила',
  icon: { symbol: 'list.bullet.rectangle', tone: 'orange' },
  group: 'modules',
  children: [
    {
      id: 'defaults',
      type: 'section',
      title: 'Нові програми',
      footer: 'Що робити, коли програма вперше просить тримати Mac без сну або macOS бачить новий процес, що блокує сон.',
      children: [
        { id: 'new-request', type: 'select', module: 'keepers', key: 'newRequest', label: 'Запит через MaControl', icon: { symbol: 'bell.badge', tone: 'orange' }, value: 'ask', options: RULE_OPTIONS },
        { id: 'new-assertion', type: 'select', module: 'keepers', key: 'newAssertion', label: 'Сам блокує сон', hint: 'Без запиту, через macOS', icon: { symbol: 'moon.zzz', tone: 'indigo' }, value: 'allow', options: RULE_OPTIONS },
        { id: 'max-hold', type: 'select', module: 'keepers', key: 'maxHold', label: 'Найдовше тримати', icon: { symbol: 'timer', tone: 'accent' }, value: '120', options: HOLD_OPTIONS },
      ],
    },
    {
      id: 'rules',
      type: 'section',
      title: 'Правила програм · 4',
      actions: [
        {
          id: 'add-rule',
          label: 'Додати програму',
          icon: { symbol: 'plus', tone: 'accent' },
          variant: 'default',
          action: { module: 'keepers', name: 'addRule' },
          form: {
            title: 'Нове правило',
            submit: 'Додати',
            fields: [
              { name: 'app', label: 'Програма', kind: 'text', placeholder: 'Назва або bundle id', hint: 'Як у «Моніторі активності»: zoom.us, com.transmissionbt.Transmission', required: true },
              { name: 'rule', label: 'Правило', kind: 'select', options: RULE_OPTIONS, value: 'allow' },
              { name: 'maxHold', label: 'Тримати не довше', kind: 'number', min: 5, max: 1440, step: 5, unit: 'хв', value: '120', hint: 'Лише для «Дозволити»' },
            ],
          },
        },
      ],
      footer: 'Дозволити — тримає без питань у межах ліміту. Питати — запит щоразу. Заборонити — запит відхиляється, а процес, що сам блокує сон, MaControl не зважає і приспить Mac за таймером.',
      children: [
        rule('zoom', 'zoom.us', 'allow', 'До 4 год · додано вручну'),
        rule('claude-code', 'Claude Code', 'allow', 'До 2 год · з запиту'),
        rule('chrome', 'Google Chrome', 'ask', 'Відео тримає без запиту'),
        rule('transmission', 'Transmission', 'deny', 'Заборонено вручну'),
      ],
    },
  ],
});

/** Keepers: нова сторінка «Програми» — програми, які просять тримати Mac через MaControl. */
export const keepersMock: MockModule = {
  moduleId: 'keepers',
  module: { id: 'keepers', title: 'Keepers', icon: { symbol: 'macwindow', tone: 'orange' }, permissions: [] },
  routes: {
    addRule: ({ app }) => accepted('Правило прийнято', String(app ?? '')),
    allow: () => accepted('Дозвіл прийнято'),
    deny: () => accepted('Відмову прийнято'),
  },
  pages: (now) => [
    {
      id: 'keepers-apps',
      module: 'keepers',
      title: 'Програми',
      icon: { symbol: 'macwindow', tone: 'orange' },
      group: 'modules',
      children: [
        {
          id: 'requests',
          type: 'section',
          title: 'Запити · 1',
          footer: 'Програма просить MaControl потримати Mac без сну на час своєї роботи. Дозвіл діє, доки ти його не забереш.',
          children: [
            { id: 'req-claude-code', type: 'item', title: 'Claude Code', icon: { symbol: 'terminal', tone: 'accent' }, status: { label: 'чекає', tone: 'orange', pulse: true }, comment: 'Хоче тримати до 2 год, поки йде задача · через MCP', actions: answer('claude-code') },
          ],
        },
        {
          id: 'holding',
          type: 'section',
          title: 'Зараз тримають',
          footer: 'Увімкнено — MaControl зважає на програму: не притемнює екран, поки вона тримає. Вимкнено — лише показує її.',
          children: [
            { id: 'hold-chrome', type: 'item', title: 'Google Chrome', icon: { symbol: 'macwindow', tone: 'gray' }, status: { label: 'відео', tone: 'green' }, comment: `з ${hhmm(at(now, -18))}`, control: { type: 'switch', value: true, setting: { module: 'keepers', key: 'respect.chrome' } } },
            { id: 'hold-claude', type: 'item', title: 'Claude', icon: { symbol: 'terminal', tone: 'gray' }, status: { label: 'система', tone: 'green' }, comment: `з ${hhmm(at(now, -64))}`, control: { type: 'switch', value: false, setting: { module: 'keepers', key: 'respect.claude' } } },
          ],
        },
        {
          id: 'allowed',
          type: 'section',
          title: 'З дозволом',
          children: [
            {
              id: 'allowed-zoom',
              type: 'item',
              title: 'zoom.us',
              icon: { symbol: 'macwindow', tone: 'accent' },
              status: { label: 'до 4 год', tone: 'accent' },
              comment: 'Тримає під час дзвінка',
              actions: [{ id: 'revoke', label: 'Забрати дозвіл', variant: 'danger', action: { module: 'keepers', name: 'revoke', params: { app: 'zoom' } } }],
            },
          ],
        },
        {
          id: 'recent',
          type: 'section',
          title: 'Останні запити',
          children: [
            {
              id: 'recent-list',
              type: 'list',
              items: [
                { id: 'r1', label: 'zoom.us', value: 'дозволено', hint: `сьогодні о ${hhmm(at(now, -180))} · 52 хв` },
                { id: 'r2', label: 'Transmission', value: 'відхилено', hint: 'вчора о 23:10' },
              ],
            },
          ],
        },
      ],
    },
    rulesPage(),
  ],
};
