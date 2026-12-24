import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { conditionPaths, evalCondition, isDisabled, isVisible } from '../src/condition.ts';

const cases = JSON.parse(readFileSync(new URL('../fixtures/conditions.json', import.meta.url), 'utf8'));

for (const c of cases) {
  test(`condition: ${c.name}`, () => {
    const src = { state: c.state, draft: c.draft };
    const got = c.kind === 'eval' ? evalCondition(c.condition, src) : c.kind === 'disabled' ? isDisabled(c.conditions, src) : isVisible(c.conditions, src);
    assert.equal(got, c.expect);
  });
}

test('conditions: undefined lists', () => {
  assert.equal(isDisabled(undefined, { state: {} }), false);
  assert.equal(isVisible(undefined, { state: {} }), true);
});

test('conditionPaths: default scope is state', () => {
  assert.deepEqual(conditionPaths([{ path: 'a', op: 'truthy' }, { path: 'b', op: 'falsy', scope: 'draft' }]), [
    { scope: 'state', path: 'a' },
    { scope: 'draft', path: 'b' },
  ]);
});
