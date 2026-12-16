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
  assert.equal(tree.m.pages[0].id, 'm.a');
  assert.equal(tree.m.pages[0].nodes[0].children[0].title, 'T');
  assert.equal(tree.m.pages[1].id, 'm.b');
  assert.equal(tree.m.pages[1].loaded, false);
  assert.equal(tree.m.pages[1].nodes, undefined);
});

test('index: one flat row per id with parent and children', () => {
  const rows = appIndex(shell, new Map([['m.a', layout]]))!;
  assert.ok(Array.isArray(rows));
  assert.deepEqual(rows.map((row) => row.id), ['m', 'm.a', 'm.a.s', 'm.a.s.r', 'm.b']);
  const byId = (id: string) => rows.find((row) => row.id === id)!;
  assert.deepEqual(byId('m').children, ['m.a', 'm.b']);
  assert.equal(byId('m.a.s').parentId, 'm.a');
  assert.deepEqual(byId('m.a').children, ['m.a.s']);
  assert.equal(byId('m.b').loaded, false);
});

test('no shell, no content', () => {
  assert.equal(appTree(null, new Map()), undefined);
  assert.equal(appIndex(null, new Map()), undefined);
});

test('no object key in the tree or the index contains a dot', () => {
  const walk = (value: unknown, path: string) => {
    if (Array.isArray(value)) value.forEach((item, i) => walk(item, `${path}[${i}]`));
    else if (value && typeof value === 'object') for (const [key, child] of Object.entries(value)) {
      assert.ok(!key.includes('.'), `dotted key ${key} at ${path}`);
      walk(child, `${path}.${key}`);
    }
  };
  const loaded = new Map([['m.a', layout]]);
  walk(appTree(shell, loaded), 'tree');
  walk(appIndex(shell, loaded), 'index');
});
