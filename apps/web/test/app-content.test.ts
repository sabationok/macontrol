import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { UiPageLayout, UiShell } from '@macontrol/contracts';
import { appIndex, appTree } from '../src/sdui/app-content.ts';

const shell = {
  rev: 'r',
  app: { title: 'MaControl' },
  modules: [{ id: 'm', title: 'Модуль', icon: { symbol: 'x' }, permissions: [] }],
  pages: [
    { id: 'm.a', module: 'm', title: 'A', icon: { symbol: 'x' }, group: 'modules' },
    { id: 'm.b', module: 'm', title: 'B', icon: { symbol: 'x' }, group: 'modules' },
  ],
} as unknown as UiShell;

const layout = {
  id: 'm.a',
  rev: '1',
  root: 'm.a',
  nodes: {
    'm.a': { id: 'm.a', parentId: null, children: ['m.a.s'], node: { type: 'page' } },
    'm.a.s': { id: 'm.a.s', parentId: 'm.a', children: ['m.a.s.r'], node: { type: 'section' } },
    'm.a.s.r': { id: 'm.a.s.r', parentId: 'm.a.s', children: [], node: { type: 'row', title: 'T' } },
  },
} as unknown as UiPageLayout;

test('tree: modules → pages → nodes → children, not loaded page has no nodes', () => {
  const tree = appTree(shell, new Map([['m.a', layout]])) as any;
  assert.equal(tree.m.pages['m.a'].nodes[0].children[0].title, 'T');
  assert.equal(tree.m.pages['m.b'].loaded, false);
  assert.equal(tree.m.pages['m.b'].nodes, undefined);
});

test('index: one flat row per id with parent and children', () => {
  const rows = appIndex(shell, new Map([['m.a', layout]]))!;
  assert.deepEqual(Object.keys(rows), ['m', 'm.a', 'm.a.s', 'm.a.s.r', 'm.b']);
  assert.deepEqual(rows['m']!.children, ['m.a', 'm.b']);
  assert.equal(rows['m.a.s']!.parentId, 'm.a');
  assert.deepEqual(rows['m.a']!.children, ['m.a.s']);
  assert.equal(rows['m.b']!.loaded, false);
});

test('no shell, no content', () => {
  assert.equal(appTree(null, new Map()), undefined);
  assert.equal(appIndex(null, new Map()), undefined);
});
