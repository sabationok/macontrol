import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { UiRow } from '@macontrol/contracts';
import { planTabsNode } from '../src/modules/helpers/plan-tabs-node';
import { sessionCardLive, sessionTimeRows, type SessionCard } from '../src/modules/helpers/session-card';

const card = (module: 'awake' | 'sleep'): SessionCard => ({
  module,
  paths: module === 'awake'
    ? { session: 'awake.session', until: 'awake.session.until', from: 'awake.session.startedAt' }
    : { session: 'sleep.session', until: 'sleep.session.sleepAt', from: 'sleep.session.startedAt' },
  tone: 'orange',
  timerId: 'timer',
  buttonsId: 'buttons',
  texts: { running: 'r', untilCaption: 'u', planCaption: 'p', stop: 's' },
  duration: { key: 'duration', seconds: {} },
});

for (const module of ['awake', 'sleep'] as const) {
  test(`${module}: time rows are built once and stay identical`, () => {
    const first = sessionTimeRows(card(module));
    assert.deepEqual(first, sessionTimeRows(card(module)));
    assert.deepEqual(first.map(({ id }) => id), ['add', 'until']);
    for (const node of first) assert.deepEqual(node.show, { path: `${module}.session.phase`, when: ['running', 'paused'] });

    const add = first[0] as UiRow;
    assert.equal(add.label, 'Додати');
    assert.equal(add.control?.type, 'choice');
    const options = add.control?.type === 'choice' ? add.control.options : [];
    assert.deepEqual(options.map((o) => o.label), ['+15 хв', '+30 хв', '+1 г', '+2 г']);
    assert.deepEqual(options.map((o) => o.action.params), [{ minutes: 15 }, { minutes: 30 }, { minutes: 60 }, { minutes: 120 }]);
    assert.ok(options.every((o) => o.action.module === module && o.action.name === 'extend'));

    const until = first[1] as UiRow;
    assert.equal(until.label, 'До');
    assert.deepEqual(until.control, { type: 'time', action: { module, name: 'endAt' }, confirmLabel: 'Змінити' });
    assert.deepEqual(until.bind, { props: { value: `${module}.view.endAt`, valueDay: `${module}.view.endDay`, valueIn: `${module}.view.endIn` } });
  });
}

test('the plan tab «Час» is a time field without options', () => {
  const icon = { symbol: 'clock', tone: 'accent' } as const;
  const tabs = planTabsNode('awake', { key: 'duration', label: 'Тривалість', icon, options: [{ value: '1', label: '1' }] }, { key: 'draft.until', label: 'Не спати до', icon });
  assert.equal(tabs.type, 'tabs');
  const [period, time] = (tabs as Extract<typeof tabs, { type: 'tabs' }>).tabs;
  assert.equal((period.children[0] as UiRow).control?.type, 'select');
  assert.deepEqual((time.children[0] as UiRow).control, { type: 'time', setting: { module: 'awake', key: 'draft.until' }, confirmLabel: 'Зберегти' });
});

test('sessionCardLive carries the end clock, day and minutes only with a session', () => {
  const end = { endAt: '14:30', endDay: 'today', endIn: 59 } as const;
  const live = sessionCardLive(true, true, { seconds: 1 }, null, end);
  assert.deepEqual([live.endAt, live.endDay, live.endIn], ['14:30', 'today', 59]);
  const idle = sessionCardLive(true, false, { seconds: 1 }, null, end);
  assert.deepEqual([idle.endAt, idle.endDay, idle.endIn], [null, null, null]);
});
