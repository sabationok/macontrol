import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MemoryReport } from '@macontrol/contracts';
import { isCompleteMemorySample, memorySampleFromReport } from '../src/memory/helpers/memory-sample-from-report';

const received = new Date('2026-12-15T12:00:05Z');
const legacy: MemoryReport = {
  pressure: 'warning', totalBytes: 8192, usedBytes: 4096, compressedBytes: 1024,
  swapUsedBytes: 0, swapTotalBytes: 0, apps: [],
};

test('older workers use receive time and preserve measured zeros', () => {
  const sample = memorySampleFromReport(legacy, received);
  assert.ok(isCompleteMemorySample(sample));
  assert.equal(sample.at, received.toISOString());
  assert.equal(sample.pressure, 'yellow');
  assert.equal(sample.swapUsedBytes, 0);
  assert.equal(sample.cachedBytes, undefined);
  assert.equal(sample.pageouts, undefined);
});

test('worker time and available readings survive a partial report', () => {
  const sampledAt = '2026-12-15T12:00:00.123Z';
  const unavailable = ['pressure', 'swapUsedBytes', 'cachedBytes', 'availablePercent'];
  const sample = memorySampleFromReport({
    ...legacy, sampledAt, unavailable, cachedBytes: 0, freeBytes: 2048, wiredBytes: 1024,
    pageouts: 42, swapouts: 0, pageSizeBytes: 16384,
  }, received);
  assert.equal(sample.at, sampledAt);
  assert.deepEqual(sample.unavailable, unavailable);
  assert.equal(sample.pressure, undefined);
  assert.equal(sample.swapUsedBytes, undefined);
  assert.equal(sample.cachedBytes, undefined);
  assert.equal(sample.availablePercent, undefined);
  assert.equal(sample.freeBytes, 2048);
  assert.equal(sample.wiredBytes, 1024);
  assert.equal(sample.pageouts, 42);
  assert.equal(sample.swapouts, 0);
  assert.equal(sample.pageSizeBytes, 16384);
  assert.equal(isCompleteMemorySample(sample), false);
});
