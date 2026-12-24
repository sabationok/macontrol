import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Request, Response } from 'express';
import { DataStaleEvent } from '../src/common/events/data-stale.event';
import { ModuleEventsService } from '../src/common/events/module-events.service';
import { DataController } from '../src/modules/data.controller';
import { DataRegistryService } from '../src/modules/data-registry.service';
import { DataWatchService } from '../src/modules/data-watch.service';
import type { ModuleContext } from '../src/modules/types/module-manifest';
import type { SettingsService } from '../src/settings/settings.service';
import { MB } from '../src/traffic/constants/traffic';
import type { NetworksService } from '../src/traffic/services/networks.service';
import type { TrafficLimitsService } from '../src/traffic/services/traffic-limits.service';
import type { TrafficService } from '../src/traffic/services/traffic.service';
import { EMPTY } from 'rxjs';
import { TrafficView } from '../src/traffic/traffic.view';
import { declaredModules } from './support/declared-fixtures';

class FakeRes {
  statusCode = 200;
  headers: Record<string, string> = {};
  body: unknown;
  setHeader(name: string, value: string) { this.headers[name] = value; }
  status(code: number) { this.statusCode = code; return this; }
  json(body: unknown) { this.body = body; }
  end() {}
}

const totals = (inBytes: number, outBytes: number, costly = 0) => ({ in: inBytes, out: outBytes, costly, free: inBytes + outBytes - costly });
const apps = [
  { name: 'Safari', ...totals(30 * MB, 10 * MB, 5 * MB) },
  { name: 'Mail', ...totals(2 * MB, MB) },
];
const fakeTraffic = {
  days: () => ({ today: totals(32 * MB, 11 * MB, 5 * MB), yesterday: totals(16 * MB, 11 * MB) }),
  apps: () => apps,
  appStats: () => [],
  reportedAt: '2026-12-15T10:00:00.000Z',
  costly: null,
} as unknown as TrafficService;
const fakeLimits = { list: () => [{ id: 7, app: 'Safari', limitMb: 100 }] } as unknown as TrafficLimitsService;
const fakeNetworks = {
  current: null,
  ssid: 'Home',
  list: () => [],
  titleOf: () => 'Home',
  costOf: () => null,
} as unknown as NetworksService;
const fakeSettings = { get: () => undefined } as unknown as SettingsService;
const ctx = { setting: () => undefined, mac: undefined } as unknown as ModuleContext;

const module = () => declaredModules(new TrafficView({ changed$: EMPTY, ...fakeTraffic } as unknown as typeof fakeTraffic, { changed$: EMPTY, ...fakeLimits } as unknown as typeof fakeLimits, { currentChanged$: EMPTY, ...fakeNetworks } as unknown as typeof fakeNetworks, fakeSettings))[0];
const controller = () => new DataController(new DataRegistryService([module()]), new DataWatchService(new ModuleEventsService()));

async function read(source: string, query: Record<string, string>): Promise<{ status: number; value: unknown }> {
  const res = new FakeRes();
  await controller().getData(source, query, { headers: {} } as Request, res as unknown as Response);
  return { status: res.statusCode, value: (res.body as { data?: { value: unknown } } | undefined)?.data?.value };
}

/** Усі числа у значенні й шляхи до них. */
function numbers(value: unknown, path = 'view'): string[] {
  if (typeof value === 'number') return [path];
  if (Array.isArray(value)) return value.flatMap((item, index) => numbers(item, `${path}[${index}]`));
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([key, item]) => numbers(item, `${path}.${key}`));
  return [];
}

test('traffic state branch carries no measurement: no numbers, no lists, no charts', () => {
  const view = module().view(ctx) as Record<string, unknown>;
  assert.deepEqual(Object.keys(view).sort(), ['app', 'network', 'networks']);
  assert.deepEqual(numbers(view), []);
  assert.deepEqual(Object.keys((view.app as Record<string, unknown>)['safari'] ?? {}).sort(), ['limit', 'name']);
  for (const gone of ['in', 'out', 'costly', 'apps', 'filter', 'limits', 'list']) assert.equal(view[gone], undefined, gone);
});

test('traffic.overview serves one part per node', async () => {
  const limit = await read('traffic.overview', { part: 'limit' });
  assert.equal(limit.status, 200);
  // Без збереженого налаштування діє типовий ліміт дорогих мереж (1024 МБ).
  assert.deepEqual(limit.value, { value: 5, max: 1024, valueLabel: (limit.value as { valueLabel: string }).valueLabel });

  const incoming = (await read('traffic.overview', { part: 'in' })).value as { value: unknown; unit: string; compare: unknown };
  assert.equal(typeof incoming.unit, 'string');
  assert.ok(incoming.compare);

  const list = (await read('traffic.overview', { part: 'apps.list' })).value as { items: Array<{ id: string }>; empty: string };
  assert.deepEqual(list.items.map((item) => item.id), ['Safari', 'Mail']);

  assert.equal((await read('traffic.overview', { part: 'apps.more' })).value, null);
  assert.equal((await read('traffic.overview', { part: 'unknown' })).value, null);
});

test('traffic.app serves a part by the app key and nothing for an unknown key', async () => {
  const nets = (await read('traffic.app', { part: 'nets', key: 'safari' })).value as { items: Array<{ id: string }> };
  assert.deepEqual(nets.items.map((item) => item.id), ['costly', 'free']);
  const stats = (await read('traffic.app', { part: 'stats', key: 'safari' })).value as { periods: unknown[] };
  assert.deepEqual(stats.periods, []);
  assert.equal((await read('traffic.app', { part: 'in', key: 'nope' })).value, null);
});

test('traffic.limits serves the usage bar by the limit id; traffic.networks serves the lists', async () => {
  const used = (await read('traffic.limits', { part: 'used', id: '7' })).value as { value: number; valueLabel: string };
  assert.equal(used.value, 40);
  assert.ok(used.valueLabel.length > 0);
  assert.equal((await read('traffic.limits', { part: 'used', id: '99' })).value, null);

  const current = (await read('traffic.networks', { part: 'current' })).value as { items: Array<{ id: string }> };
  assert.deepEqual(current.items.map((item) => item.id), ['net-unknown']);
  assert.deepEqual((await read('traffic.networks', { part: 'known' })).value, { items: [] });
});

test('a new sample marks the traffic sources stale, no timers involved', async () => {
  const { StatsService } = await import('../src/stats');
  const { MemoryStatsHotBuffer } = await import('../src/stats/adapters/memory-stats-hot-buffer');
  const { TrafficService: Service } = await import('../src/traffic/services/traffic.service');
  const events = new ModuleEventsService();
  const seen: string[] = [];
  events.on(DataStaleEvent).subscribe((event) => seen.push(event.source));
  const stats = new StatsService({ addBatch() {}, sumCells: () => [], sumSeries: () => [], exists: () => false, delete() {} } as never, new MemoryStatsHotBuffer());
  const traffic = new Service(stats, events);
  traffic.setCostly(true);
  assert.deepEqual(seen, ['traffic.overview', 'traffic.app', 'traffic.limits']);
});
