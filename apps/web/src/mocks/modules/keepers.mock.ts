// TODO(cleanup): видалити, коли сторінка «Програми» в Keepers прийде з агента.
import { readStatePath, settingStatePath, type AppState, type StatePatchOp, type UiList, type UiMenuItem, type UiNode, type UiOption, type UiPage } from '@macontrol/contracts';
import { at, countOn, hhmm, shownWhenOn, type MockModule, type MockReply } from '../mock-module';

/** Шматок стейту мок-модуля: рядки списків (`on` / `off`), підписи, останні запити. */
const S = 'modules.keepers';
const TITLES: Record<string, string> = { 'claude-code': 'Claude Code', zoom: 'zoom.us', chrome: 'Google Chrome', transmission: 'Transmission' };
type UiListItem = UiList['items'][number];

/** Початкові «Останні запити»: стейт мок-сервера, тож живуть у стейті, а не в сторінці. */
const RECENT: UiListItem[] = [
  { id: 'r1', label: 'zoom.us', value: 'дозволено', hint: `сьогодні о ${hhmm(at(new Date(), -180))} · 52 хв` },
  { id: 'r2', label: 'Transmission', value: 'відхилено', hint: 'вчора о 23:10' },
];

const RULE_LABEL: Record<string, string> = { allow: 'Дозволити', ask: 'Питати', deny: 'Заборонити' };

const rulesTitle = (state: AppState, override: Record<string, string>): StatePatchOp => ({
  path: `${S}.titles.rules`,
  value: `Правила програм · ${countOn(state, `${S}.rules`, override)}`,
});

/** Новий запис «Останніх запитів» зверху списку, який уже лежить у стейті. */
function recent(state: AppState, app: string, value: string): StatePatchOp {
  const items = (readStatePath(state, `${S}.recent`) as UiListItem[] | undefined) ?? [];
  const item: UiListItem = { id: `r${Date.now()}`, label: TITLES[app] ?? app, value, hint: `сьогодні о ${hhmm(new Date().toISOString())}` };
  return { path: `${S}.recent`, value: [item, ...items] as unknown as StatePatchOp['value'] };
}

/** Відповідь на запит програми: запит зникає, (дозвіл — зʼявляється в «З дозволом»), запис в «Останніх». */
function answerRequest(state: AppState, app: string, allow: boolean): MockReply {
  const ops: StatePatchOp[] = [
    { path: `${S}.requests.${app}`, value: 'off' },
    { path: `${S}.titles.requests`, value: `Запити · ${countOn(state, `${S}.requests`, { [app]: 'off' })}` },
    recent(state, app, allow ? 'дозволено' : 'відхилено'),
  ];
  if (allow) ops.push({ path: `${S}.grants.${app}`, value: 'on' });
  return { status: 200, ops, notify: { kind: 'success', title: allow ? 'Дозволено' : 'Відхилено', detail: TITLES[app] ?? app } };
}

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
    ...shownWhenOn(`${S}.rules.${app}`),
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
      bind: { props: { title: `${S}.titles.rules` } },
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
        // Місце під правило з форми «Додати програму»: назву й підпис кладе маршрут `addRule`.
        { ...rule('new', '', 'allow', ''), bind: { props: { title: `${S}.newRule.title`, comment: `${S}.newRule.comment` } } },
      ],
    },
  ],
});

/** Keepers: нова сторінка «Програми» — програми, які просять тримати Mac через MaControl. */
export const keepersMock: MockModule = {
  moduleId: 'keepers',
  module: { id: 'keepers', title: 'Keepers', icon: { symbol: 'macwindow', tone: 'orange' }, permissions: [] },
  state: [
    { path: `${S}.requests.claude-code`, value: 'on' },
    { path: `${S}.titles.requests`, value: 'Запити · 1' },
    { path: `${S}.grants.zoom`, value: 'on' },
    { path: `${S}.grants.claude-code`, value: 'off' },
    ...['zoom', 'claude-code', 'chrome', 'transmission'].map((app) => ({ path: `${S}.rules.${app}`, value: 'on' })),
    { path: `${S}.rules.new`, value: 'off' },
    { path: `${S}.newRule.title`, value: '' },
    { path: `${S}.newRule.comment`, value: '' },
    { path: `${S}.titles.rules`, value: 'Правила програм · 4' },
    { path: `${S}.recent`, value: RECENT as unknown as StatePatchOp['value'] },
  ],
  routes: {
    allow: ({ app }, state) => answerRequest(state, String(app), true),
    deny: ({ app }, state) => answerRequest(state, String(app), false),
    revoke: ({ app }) => ({
      status: 200,
      ops: [{ path: `${S}.grants.${app}`, value: 'off' }],
      notify: { kind: 'success', title: 'Дозвіл забрано', detail: TITLES[String(app)] ?? String(app) },
    }),
    removeRule: ({ app }, state) => ({
      status: 200,
      ops: [{ path: `${S}.rules.${app}`, value: 'off' }, rulesTitle(state, { [String(app)]: 'off' })],
      notify: { kind: 'success', title: 'Правило прибрано' },
    }),
    addRule: ({ app, rule: value, maxHold }, state) => {
      const ruleValue = String(value ?? 'allow');
      const comment = ruleValue === 'allow' ? `До ${maxHold ?? 120} хв · додано вручну` : `${RULE_LABEL[ruleValue] ?? ruleValue} · додано вручну`;
      return {
        status: 201,
        ops: [
          { path: `${S}.rules.new`, value: 'on' },
          { path: `${S}.newRule.title`, value: String(app) },
          { path: `${S}.newRule.comment`, value: comment },
          { path: settingStatePath({ module: 'keepers', key: 'rule.new' }), value: ruleValue },
          rulesTitle(state, { new: 'on' }),
        ],
        notify: { kind: 'success', title: 'Правило додано', detail: String(app) },
      };
    },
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
          bind: { props: { title: `${S}.titles.requests` } },
          footer: 'Програма просить MaControl потримати Mac без сну на час своєї роботи. Дозвіл діє, доки ти його не забереш.',
          children: [
            { id: 'req-claude-code', ...shownWhenOn(`${S}.requests.claude-code`), type: 'item', title: 'Claude Code', icon: { symbol: 'terminal', tone: 'accent' }, status: { label: 'чекає', tone: 'orange', pulse: true }, comment: 'Хоче тримати до 2 год, поки йде задача · через MCP', actions: answer('claude-code') },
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
              ...shownWhenOn(`${S}.grants.zoom`),
              type: 'item',
              title: 'zoom.us',
              icon: { symbol: 'macwindow', tone: 'accent' },
              status: { label: 'до 4 год', tone: 'accent' },
              comment: 'Тримає під час дзвінка',
              actions: [{ id: 'revoke', label: 'Забрати дозвіл', variant: 'danger', action: { module: 'keepers', name: 'revoke', params: { app: 'zoom' } } }],
            },
            {
              id: 'allowed-claude-code',
              ...shownWhenOn(`${S}.grants.claude-code`),
              type: 'item',
              title: 'Claude Code',
              icon: { symbol: 'terminal', tone: 'accent' },
              status: { label: 'до 2 год', tone: 'accent' },
              comment: 'Тримає, поки йде задача · через MCP',
              actions: [{ id: 'revoke', label: 'Забрати дозвіл', variant: 'danger', action: { module: 'keepers', name: 'revoke', params: { app: 'claude-code' } } }],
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
              bind: { props: { items: `${S}.recent` } },
              items: RECENT,
            },
          ],
        },
      ],
    },
    rulesPage(),
  ],
};
