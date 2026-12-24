import assert from 'node:assert/strict';
import { test } from 'node:test';
import { wheelDelta, wheelValue } from '../src/ui-shim/time-wheel.ts';

test('each drum wraps independently in both directions', () => {
  assert.equal(wheelValue(23, 'hour', 1), 0);
  assert.equal(wheelValue(0, 'hour', -1), 23);
  assert.equal(wheelValue(59, 'minute', 1), 0);
  assert.equal(wheelValue(0, 'minute', -61), 59);
});

test('trackpad steps retain partial motion until the direction changes', () => {
  const first = wheelDelta(0, 0, 30);
  assert.deepEqual(first, { steps: 0, remainder: 30 });
  assert.deepEqual(wheelDelta(first.remainder, 0, 30), { steps: 1, remainder: 12 });
  assert.equal(wheelDelta(20, 0, -48).steps, -1);
});

test('one wheel notch moves one row and discards excess motion', () => {
  assert.deepEqual(wheelDelta(0, 0, 100), { steps: 1, remainder: 0 });
  assert.deepEqual(wheelDelta(0, 0, -100), { steps: -1, remainder: 0 });
  assert.equal(wheelDelta(0, 1, 3).steps, 1);
  assert.equal(wheelDelta(0, 2, -1).steps, -1);
});
