import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { UiNode } from '@macontrol/contracts';
import { assertTabsPlacement } from '../src/modules/helpers/assert-tabs-placement';
import { buildSessionPage } from '../src/modules/awake/pages/session-page';
import { buildTimerPage } from '../src/modules/sleep/pages/timer-page';
import { normalizePage } from '../src/modules/helpers/normalize-page';
import type { ModuleContext } from '../src/modules/types/mac-module';

const text: UiNode = { id: 'row', type: 'text', text: 'Row' };
const tabs = (...children: UiNode[]): UiNode => ({ id: 'switch', type: 'tabs', tabs: [{ id: 'one', label: 'One', children }] });
const section = (...children: UiNode[]): UiNode => ({ id: 'block', type: 'section', children });
const check = (...children: UiNode[]) => assertTabsPlacement({ id: 'example', children });

test('page switch first', () => check(tabs(), text));
test('block switch first with siblings', () => check(text, section(tabs(), text)));
test('section in tab', () => check(tabs(section(tabs()))));
test('late page switch', () => assert.throws(() => check(text, tabs()), /example.*switch/));
test('late block switch', () => assert.throws(() => check(section(text, tabs())), /example.*switch/));
test('tab directly inside tab', () => assert.throws(() => check(tabs(tabs())), /example.*switch/));
test('tab directly inside drill item', () => assert.throws(() => check({
  id: 'sources', type: 'drillList', items: [{ id: 'one', title: 'One', children: [tabs()] }],
}), /example.*switch/));

test('tabs cannot be direct shared children', () => {
  assert.throws(() => check({ id: 'plan', type: 'tabs', tabs: [], shared: [tabs()] }), /example.*switch/);
});

for (const build of [buildSessionPage, buildTimerPage]) {
  test(`${build.name} shares one timer above the plan panels`, () => {
    const page = build({
      settingNode: (id: string) => ({ ...text, id }),
      settingDefinition: (key: string) => ({ key, type: 'switch', label: key }),
    } as unknown as ModuleContext);
    assertTabsPlacement(page);
    const card = page.children.find(node => node.type === 'section');
    assert.ok(card?.type === 'section');
    const plan = card.children[0];
    assert.ok(plan?.type === 'tabs');
    assert.equal(plan.id, 'plan');
    assert.equal(plan.look, 'tabs');
    assert.deepEqual(plan.shared?.map(node => node.type), ['timer']);
    assert.equal(card.children[1]?.id, 'add');
    const { nodes } = normalizePage(page);
    const timers = Object.values(nodes).filter(row => row.node.type === 'timer');
    assert.deepEqual(timers.map(row => row.parentId), [`${page.id}.plan`]);
  });
}
