import assert from 'node:assert/strict';
import test from 'node:test';
import type { UiSettingChange } from '@macontrol/contracts';
import { moduleDraft, nodeView } from '../src/sdui/node-conditions.ts';

test('session conditions use the page module and current power, then the original state path', () => {
  const lock = { module: 'sample', key: 'draft.start.lock', target: 'session', value: true } as const;
  const entries: UiSettingChange[] = [
    { ...lock, power: 'battery', value: false },
    { ...lock, power: 'ac' },
    { ...lock, module: 'other', power: 'battery' },
    { ...lock, key: 'start.delay', value: 0 },
    { ...lock, key: 'draft.start.other', target: undefined },
  ];
  const draft = moduleDraft(entries, 'sample', 'battery');
  assert.equal(JSON.stringify(draft), '{"start":{"lock":false,"delay":0}}');
  const node = { disableIf: [{ scope: 'draft', path: 'start.lock', op: 'truthy' }] } as const;
  const state = { start: { lock: true } };
  const check = (draft: unknown) => nodeView({ disableIf: [...node.disableIf] }, { state, draft });
  assert.equal(check(draft).disabled, false);
  assert.equal(check(moduleDraft(entries, 'sample', 'ac')).disabled, true);
  assert.strictEqual(check(undefined), check(moduleDraft(entries, 'missing')));
});

test('hidden nodes skip disableIf and keep a stable snapshot', () => {
  const check = () => nodeView({
    visibleIf: [{ path: 'shown', op: 'truthy' }],
    get disableIf(): never { throw new Error('hidden node read disableIf'); },
  }, { state: {} });
  assert.deepEqual(check(), { visible: false });
  assert.strictEqual(check(), check());
});
