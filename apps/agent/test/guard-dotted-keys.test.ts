import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dottedKeyModeOf, guardDottedKeys } from '../src/app-state/helpers/guard-dotted-keys';

test('a module branch with a dotted key is rejected with the full path', () => {
  assert.throws(() => guardDottedKeys({ mod: { view: { 'a.b': 1 } } }, 'throw', () => undefined), /mod\.view\.a\.b/);
});

test('production drops the key and reports each path once', () => {
  const dropped: string[] = [];
  const seen = new Set<string>();
  const input = { mod: { ok: 1, 'a.b': 2, list: [{ 'x.y': 1, z: 2 }] } };
  const out = guardDottedKeys(input, 'drop', (path) => dropped.push(path), seen);
  guardDottedKeys(input, 'drop', (path) => dropped.push(path), seen);
  assert.deepEqual(out, { mod: { ok: 1, list: [{ z: 2 }] } });
  assert.deepEqual(dropped, ['mod.a.b', 'mod.list[0].x.y']);
});

test('only production drops', () => {
  assert.equal(dottedKeyModeOf('production'), 'drop');
  assert.equal(dottedKeyModeOf('dev'), 'throw');
  assert.equal(dottedKeyModeOf(undefined), 'throw');
});

test('the mock-worker state fixture has no dotted keys', async () => {
  const { readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const state = JSON.parse(readFileSync(join(process.cwd(), 'test', 'fixtures', 'state-mock-worker.json'), 'utf8'));
  assert.doesNotThrow(() => guardDottedKeys(state, 'throw', () => undefined));
});

test('ui:revs and the relay revs carry dotted page ids as values, never as keys', () => {
  const revs: import('@macontrol/contracts').UiStoreRevs = { shell: 's', pages: [{ id: 'telegram.bot', rev: '1' }, { id: 'telegram.manager', rev: '2' }] };
  assert.doesNotThrow(() => guardDottedKeys(JSON.parse(JSON.stringify(revs)), 'throw', () => undefined));
});
