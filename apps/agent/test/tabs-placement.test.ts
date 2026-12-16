import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { UiNode } from '@macontrol/contracts';
import { assertTabsPlacement } from '../src/modules/helpers/assert-tabs-placement';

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
