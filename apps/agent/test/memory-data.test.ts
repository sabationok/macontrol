import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Request, Response } from 'express';
import { DataController } from '../src/modules/data.controller';
import { DataRegistryService } from '../src/modules/data-registry.service';
import { DataWatchService } from '../src/modules/data-watch.service';
import { ModuleEventsService } from '../src/common/events/module-events.service';
import { MemoryMacModule } from '../src/memory/memory.mac-module';
import type { MemoryService } from '../src/memory/services/memory';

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
const app = { key: 'claude', title: 'Claude', bytes: 4 * GB, processes: 3, bundlePath: '/Applications/Claude.app', self: false, groups: [] };
const sample = { at: new Date().toISOString(), pressure: 'normal', totalBytes: 16 * GB, usedBytes: 10 * GB, compressedBytes: GB, swapUsedBytes: 0, swapTotalBytes: 0, top: [app] };

const fakeMemory = {
  view: () => ({ sample, trends: {}, warnedAt: null, swapTrend: 'flat', events: [] }),
  top: () => [app],
  topFilter: () => ({ count: null, minBytes: 0 }),
  closePolicy: () => ({ waitSeconds: 5, force: false }),
  appStats: () => [],
  groupStats: () => [],
  rowTrend: () => null,
} as unknown as MemoryService;

test('memory view keeps names only: no app, top or numbers in state', () => {
  const memory = new MemoryMacModule(fakeMemory);
  const view = memory.view();
  assert.deepEqual(Object.keys(view), ['names']);
  assert.equal(view.app, undefined);
  assert.equal(view.top, undefined);
  assert.deepEqual(memory.live(), { pressure: 'normal' });
});

test('memory.overview is served by the data route, one part per node', async () => {
  const controller = new DataController(new DataRegistryService([new MemoryMacModule(fakeMemory)]), new DataWatchService(new ModuleEventsService()));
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
  const memory = new MemoryMacModule({ ...fakeMemory, totalStats: () => periods } as unknown as MemoryService);
  const source = memory.data.find((item) => item.name === 'overview');
  assert.deepEqual(source?.build({ part: 'total.stats' }), { periods });
});
