import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { Subject } from 'rxjs';
import type { MemoryFastReport, MemoryReport } from '@macontrol/contracts';
import { MemoryService } from '../src/memory/services/memory/memory.service';
import type { StatGaugeSample } from '../src/stats/dto/stat-gauge-sample.dto';

const fast: MemoryFastReport = {
  sampledAt: '2026-12-15T12:00:00.123Z', pressure: 'normal', totalBytes: 8192,
  usedBytes: 4096, cachedBytes: 3072, compressedBytes: 512, wiredBytes: 768,
  freeBytes: 1024, swapUsedBytes: 0, swapTotalBytes: 2048,
};

function setup(t: TestContext) {
  const memoryFast$ = new Subject<MemoryFastReport>();
  const memory$ = new Subject<MemoryReport>();
  const writes: StatGaugeSample[] = [];
  const dependencies = [
    {}, { delete() {}, findMany: () => [] }, { get: () => undefined }, { publish() {} }, {},
    { memoryFast$, memory$, cpu$: new Subject(), configurePlugin() {} }, {},
    { recordGaugeSample: (sample: StatGaugeSample) => writes.push(sample) },
  ] as unknown as ConstructorParameters<typeof MemoryService>;
  const service = new MemoryService(...dependencies);
  service.onModuleInit();
  t.after(() => service.onModuleDestroy());
  return { memoryFast$, memory$, writes };
}

test('fast observation writes whole-Mac gauges at worker time without a page', (t) => {
  const { memoryFast$, writes } = setup(t);
  memoryFast$.next(fast);
  assert.deepEqual(writes, [{
    namespace: 'memory.total', seriesKey: 'mac', at: new Date(fast.sampledAt!),
    values: { used: 4096, cache: 3072, compressed: 512, wired: 768, free: 1024,
      'swap.used': 0, 'swap.total': 2048, pressure: 0 },
  }]);
});

test('full scan adds no totals and unchanged fast ticks still count', (t) => {
  const { memoryFast$, memory$, writes } = setup(t);
  memoryFast$.next(fast);
  memory$.next({ ...fast, apps: [] });
  assert.equal(writes.length, 1);
  memoryFast$.next({ ...fast, sampledAt: '2026-12-15T12:00:05.123Z' });
  assert.equal(writes.length, 2);
  assert.deepEqual(writes[1].values, writes[0].values);
});

test('unavailable and absent fields stay absent while measured zero survives', (t) => {
  const { memoryFast$, writes } = setup(t);
  memoryFast$.next({ ...fast, unavailable: ['cachedBytes'] });
  assert.ok(!('cache' in writes[0].values));
  memoryFast$.next({ pressure: 'normal', unavailable: ['pressure'], swapUsedBytes: 0 });
  assert.deepEqual(writes[1].values, { 'swap.used': 0 });
});

test('fast pressure records normal, warning and critical ranks', (t) => {
  const { memoryFast$, writes } = setup(t);
  for (const pressure of ['normal', 'warning', 'critical'] as const) memoryFast$.next({ pressure });
  assert.deepEqual(writes.map(({ values }) => values.pressure), [0, 1, 2]);
});
