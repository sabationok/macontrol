import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WebStoreError } from '../src/web-store/helpers/web-store-error';
import { classifyWebStoreError, nextRetry } from '../src/web-store/helpers/web-store-retry';

test('classify: network, timeout and 5xx are transient', () => {
  assert.equal(classifyWebStoreError(new Error('fetch failed')), 'transient');
  assert.equal(classifyWebStoreError(new WebStoreError(null, 0, 'down')), 'transient');
  assert.equal(classifyWebStoreError(new WebStoreError('X', 503, 'bad gateway')), 'transient');
});

test('classify: owner codes and other 4xx do not retry, TOO_MANY_ATTEMPTS waits once', () => {
  assert.equal(classifyWebStoreError(new WebStoreError('INVALID_PASSWORD', 401, 'x')), 'owner');
  assert.equal(classifyWebStoreError(new WebStoreError('PREFIX_LIMIT', 403, 'x')), 'owner');
  assert.equal(classifyWebStoreError(new WebStoreError('OTHER', 400, 'x')), 'owner');
  assert.equal(classifyWebStoreError(new WebStoreError('TOO_MANY_ATTEMPTS', 429, 'x')), 'rate-limit');
});

test('schedule: five growing steps, then stop', () => {
  const delays: number[] = [];
  for (let attempt = 0, step = nextRetry('transient', 0); step; step = nextRetry('transient', ++attempt)) {
    assert.equal(step.attempt, attempt + 1);
    assert.equal(step.of, 5);
    delays.push(step.delayMs);
  }
  assert.deepEqual(delays, [5_000, 15_000, 45_000, 120_000, 300_000]);
});

test('schedule: rate limit gets one 15 min retry, owner none', () => {
  assert.deepEqual(nextRetry('rate-limit', 0), { delayMs: 15 * 60_000, attempt: 1, of: 1 });
  assert.equal(nextRetry('rate-limit', 1), null);
  assert.equal(nextRetry('owner', 0), null);
});
