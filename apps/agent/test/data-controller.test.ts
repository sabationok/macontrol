import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Request, Response } from 'express';
import { DataController } from '../src/modules/data.controller';
import { DataRegistryService } from '../src/modules/data-registry.service';
import { DataWatchService } from '../src/modules/data-watch.service';
import { DataStaleEvent } from '../src/common/events/data-stale.event';
import { ModuleEventsService } from '../src/common/events/module-events.service';
import type { ModuleManifest } from '../src/modules/types/module-manifest';

class FakeRes {
  statusCode = 200;
  headers: Record<string, string> = {};
  body: unknown;
  setHeader(name: string, value: string) { this.headers[name] = value; }
  status(code: number) { this.statusCode = code; return this; }
  json(body: unknown) { this.body = body; }
  end() {}
}

const module = { id: 'demo', data: [{ name: 'top', scope: 'local', build: (query: Record<string, unknown>) => ({ period: query.period ?? 'day' }) }] } as unknown as ModuleManifest;

test('declared data source is served with ETag, then 304 on If-None-Match', async () => {
  const controller = new DataController(new DataRegistryService([module]), new DataWatchService(new ModuleEventsService()));
  const first = new FakeRes();
  await controller.getData('demo.top', { period: 'week' }, { headers: {} } as Request, first as unknown as Response);
  assert.equal(first.statusCode, 200);
  const etag = first.headers.ETag;
  assert.match(etag, /^"local:data:demo\.top:[0-9a-f]{16}"$/);
  assert.deepEqual((first.body as { data: { value: unknown } }).data.value, { period: 'week' });

  const second = new FakeRes();
  await controller.getData('demo.top', { period: 'week' }, { headers: { 'if-none-match': etag } } as unknown as Request, second as unknown as Response);
  assert.equal(second.statusCode, 304);
});

test('data.stale reaches only subscribers of that source', () => {
  const events = new ModuleEventsService();
  const watch = new DataWatchService(events);
  watch.onModuleInit();
  const got: string[] = [];
  watch.stale$.subscribe(({ client, source }) => got.push(`${client}:${source}`));
  watch.watch('client-aaaa', ['demo.top']);
  watch.watch('client-bbbb', ['demo.other']);
  events.publish(DataStaleEvent.type, new DataStaleEvent('demo.top'));
  assert.deepEqual(got, ['client-aaaa:demo.top']);
  watch.onModuleDestroy();
});
