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

test('app key does not depend on rank; a slug collision gets a path hash, never a rank suffix', () => {
  const a = { title: 'Helper', bundlePath: '/Applications/A/Helper.app', path: '/Applications/A/Helper.app', bytes: 300, processes: 1 };
  const b = { title: 'Helper (2)', bundlePath: '/Applications/B/Helper.app', path: '/Applications/B/Helper.app', bytes: 200, processes: 1 };
  const keysOf = (apps: typeof a[]) => Object.fromEntries(memorySampleFromReport({ ...legacy, apps }, received).top.map((app) => [app.path, app.key]));
  const first = keysOf([a, b]);
  const swapped = keysOf([{ ...b, bytes: 400 }, a]);
  assert.equal(first[a.path], 'helper');
  assert.match(first[b.path]!, /^helper-[0-9a-f]{6}$/);
  assert.equal(swapped[b.path], 'helper');
  assert.match(swapped[a.path]!, /^helper-[0-9a-f]{6}$/);
});

test('path is carried; an older worker without it gives null', () => {
  const sample = memorySampleFromReport({
    ...legacy,
    apps: [
      { title: 'node', bundlePath: null, path: '/opt/homebrew/bin/node', bytes: 20, processes: 2 },
      { title: 'Old', bundlePath: null, bytes: 10, processes: 1 },
    ],
  }, received);
  assert.equal(sample.top[0].path, '/opt/homebrew/bin/node');
  assert.equal(sample.top[1].path, null);
});

test('cpu is carried per app and group; absent stays null; same-title apps sum null-safely', () => {
  const sample = memorySampleFromReport({
    ...legacy,
    apps: [
      { title: 'Chrome', bundlePath: null, bytes: 20, processes: 2, cpu: 30 },
      { title: 'Chrome', bundlePath: null, bytes: 10, processes: 1, cpu: 12.5 },
      { title: 'Old', bundlePath: null, bytes: 5, processes: 1 },
    ],
  }, received);
  const chrome = sample.top.find((item) => item.title === 'Chrome');
  assert.equal(chrome?.cpu, 42.5);
  assert.equal(sample.top.find((item) => item.title === 'Old')?.cpu, null);
});
