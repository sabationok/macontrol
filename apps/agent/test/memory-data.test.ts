import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Request, Response } from 'express';
import { DataController } from '../src/modules/data.controller';
import { DataRegistryService } from '../src/modules/data-registry.service';
import { DataWatchService } from '../src/modules/data-watch.service';
import { ModuleEventsService } from '../src/common/events/module-events.service';
import { EMPTY } from 'rxjs';
import { MemoryView } from '../src/memory/memory.view';
import { declaredModules } from './support/declared-fixtures';
import type { MemoryService } from '../src/memory/services/memory';

const memoryModule = (memory: MemoryService) => declaredModules(new MemoryView({ changed$: { asObservable: () => EMPTY }, ...memory } as unknown as MemoryService))[0];

class FakeRes {
  statusCode = 200;
  headers: Record<string, string> = {};
  body: unknown;
  setHeader(name: string, value: string) { this.headers[name] = value; }
  status(code: number) { this.statusCode = code; return this; }
  json(body: unknown) { this.body = body; }
  end() {}
}

const GB = 1024 ** 3;
const app = { key: 'claude', title: 'Claude', bytes: 4 * GB, processes: 3, bundlePath: '/Applications/Claude.app', self: false, cpu: 42.4, groups: [] };
const sample = { at: new Date().toISOString(), pressure: 'normal', totalBytes: 16 * GB, usedBytes: 10 * GB, compressedBytes: GB, wiredBytes: 2 * GB, swapUsedBytes: 0, swapTotalBytes: 0, top: [app] };

const fakeMemory = {
  view: () => ({ sample, trends: {}, warnedAt: null, swapTrend: 'flat', events: [], cpu: { total: 37.6, cores: 10 } }),
  top: () => [app],
  topFilter: () => ({ count: null, minBytes: 0 }),
  closePolicy: () => ({ waitSeconds: 5, force: false }),
  appStats: () => [],
  appCpuStats: () => [{ id: 'hour', label: 'Година' }],
  groupStats: () => [],
  rowTrend: () => null,
} as unknown as MemoryService;

test('memory view keeps names and CPU flags only: no app, top or numbers in state', () => {
  const memory = memoryModule(fakeMemory);
  const view = memory.view();
  assert.deepEqual(Object.keys(view), ['names', 'cpu']);
  assert.equal(view.app, undefined);
  assert.equal(view.top, undefined);
  assert.deepEqual(memory.live(), { pressure: 'normal', cpu: 'yes' });
});

test('memory.overview is served by the data route, one part per node', async () => {
  const controller = new DataController(new DataRegistryService([memoryModule(fakeMemory)]), new DataWatchService(new ModuleEventsService()));
  const res = new FakeRes();
  await controller.getData('memory.overview', { part: 'used' }, { headers: {} } as Request, res as unknown as Response);
  assert.equal(res.statusCode, 200);
  const value = (res.body as { data: { value: { value: number; max: number } } }).data.value;
  assert.equal(value.value, 10);
  assert.equal(value.max, 16);

  const top = new FakeRes();
  await controller.getData('memory.overview', { part: 'top.web' }, { headers: {} } as Request, top as unknown as Response);
  const items = (top.body as { data: { value: { items: Array<{ title: string }> } } }).data.value.items;
  assert.equal(items[0].title, 'Claude');
});

test('memory.overview total.stats gives periods from the total chart source', () => {
  const periods = [{ id: 'hour', label: 'Година' }];
  const memory = memoryModule({ ...fakeMemory, totalStats: () => periods } as unknown as MemoryService);
  const source = memory.data.find((item) => item.name === 'overview');
  assert.deepEqual(source?.build({ part: 'total.stats' }), { periods });
});

test('memory.overview cpu.stats and swap.stats give periods from their own sources', () => {
  const cpu = [{ id: 'hour', label: 'Година' }];
  const swap = [{ id: 'day', label: 'День' }];
  const memory = memoryModule({ ...fakeMemory, cpuStats: () => cpu, swapStats: () => swap } as unknown as MemoryService);
  const source = memory.data.find((item) => item.name === 'overview');
  assert.deepEqual(source?.build({ part: 'cpu.stats' }), { periods: cpu });
  assert.deepEqual(source?.build({ part: 'swap.stats' }), { periods: swap });
});

test('memory.overview cpu part carries total % of all cores and the core count', () => {
  const memory = memoryModule(fakeMemory);
  const source = memory.data.find((item) => item.name === 'overview');
  const cpu = source?.build({ part: 'cpu' }) as { value: number; max: number; valueLabel: string; hint: string; tone: string };
  assert.equal(cpu.value, 37.6);
  assert.equal(cpu.max, 100);
  assert.equal(cpu.valueLabel, '38%');
  assert.match(cpu.hint, /^10 ядер/);
  assert.equal(cpu.tone, 'green');
  const idle = memoryModule({ ...fakeMemory, view: () => ({ ...fakeMemory.view(), cpu: null }) } as unknown as MemoryService);
  assert.equal(idle.data.find((item) => item.name === 'overview')?.build({ part: 'cpu' }), null);
});

test('memory.overview: CPU top, all-apps drill row, apps list and system row; no rest or totals parts', () => {
  const source = memoryModule(fakeMemory).data.find((item) => item.name === 'overview');
  const items = (part: string) => (source?.build({ part }) as { items: Array<{ id: string; title: string; open?: string; badges?: Array<{ label: string }>; data?: { cpu: number } }> }).items;
  assert.equal(source?.build({ part: 'top.cpu.web' }), null);
  assert.equal(items('top.web')[0].badges?.[1]?.label, '42%');
  assert.equal(items('top.web')[0].data?.cpu, 42.4);
  assert.equal(items('top.all.web')[0].open, 'memory.apps');
  assert.deepEqual(items('apps.web').map((item) => item.title), ['Claude']);
  assert.equal(items('apps.system.web')[0].open, 'memory.system');
  // «Інші й система»: програми поза колом (тут усі в колі) і шматок кола, що туди веде.
  assert.deepEqual(items('others.web'), []);
  const donut = source?.build({ part: 'top.donut' }) as { slices: Array<{ id: string; open?: string }> };
  assert.equal(donut.slices.find((slice) => slice.id === 'rest')?.open ?? 'memory.others', 'memory.others');
  for (const gone of ['rest.web', 'rest.mac', 'top.totals.web', 'top.totals.mac']) assert.equal(source?.build({ part: gone }), null);
});

test('memory.app: CPU row from the app and a CPU measure of the one chart; no row value without a number', () => {
  const source = memoryModule(fakeMemory).data.find((item) => item.name === 'app');
  assert.deepEqual(source?.build({ key: 'claude', part: 'tile.cpu' }), { value: '42%' });
  const stats = source?.build({ key: 'claude', part: 'stats' }) as { measures: Array<{ id: string; periods: unknown[] }> };
  assert.deepEqual(stats.measures.map((m) => m.id), ['memory', 'cpu']);
  assert.deepEqual(stats.measures[1].periods, [{ id: 'hour', label: 'Година' }]);
  assert.equal(source?.build({ key: 'claude', part: 'stats.cpu' }), null);
  const noCpu = { ...app, cpu: null };
  const memory = memoryModule({ ...fakeMemory, view: () => ({ ...fakeMemory.view(), sample: { ...sample, top: [noCpu] } }) } as unknown as MemoryService);
  assert.deepEqual(memory.data.find((item) => item.name === 'app')?.build({ key: 'claude', part: 'tile.cpu' }), null);
});
