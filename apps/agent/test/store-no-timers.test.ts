import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { Subject } from 'rxjs';
import { UiSyncService } from '../src/presence/services/ui-sync.service';
import { WebStoreService } from '../src/web-store/services/web-store.service';

type Command = [string, ...(string | number)[]];

const current = { shell: 'shell-1', pages: [{ id: 'a', rev: 'a-1' }, { id: 'b', rev: 'b-1' }] };

function setup(initial: unknown = current) {
  const values = new Map<string, string>();
  if (initial !== null) values.set('ui:revs', JSON.stringify(initial));
  const commands: Command[] = [];
  const batches: Command[][] = [];
  const changed$ = new Subject<void>();
  const store = {
    state: { status: 'connected', prefix: 'dev' },
    changed$,
    exec: async (batch: Command[]) => {
      batches.push(batch);
      commands.push(...batch);
      return {
        results: batch.map(([name, key, value]) => {
          if (name === 'SET') values.set(String(key), String(value));
          if (name === 'DEL') values.delete(String(key));
          return { result: name === 'GET' ? values.get(String(key)) ?? null : null };
        }),
      };
    },
  };
  const layoutChanged$ = new Subject<void>();
  const modules = {
    layoutChanged$,
    buildAll: async () => ({ shell: { rev: 'shell-1' }, pages: [{ id: 'a', rev: 'a-1' }, { id: 'b', rev: 'b-1' }] }),
  };
  const patches$ = new Subject<{ rev: number; ops: number[] }>();
  const state = {
    patches$,
    rev: 1,
    full(scope: string) {
      assert.equal(scope, 'all');
      return { rev: this.rev, state: {} };
    },
    patchFor(patch: { rev: number; ops: number[] }, scope: string) {
      assert.equal(scope, 'all');
      this.rev = patch.rev;
      return patch;
    },
  };
  const service = new UiSyncService(store as never, modules as never, state as never);
  return { service, batches, patches$, commands, changed$, layoutChanged$, store };
}

const writes = (commands: Command[]) => commands.filter(([name]) => name !== 'GET');

test('same stored shell and page revs: only state is written, also after a reconnect', async () => {
  const { service, commands, changed$, store } = setup();
  service.onModuleInit();
  await service.sync();
  assert.deepEqual(writes(commands).map((cmd) => cmd[1]), ['ui:state']);
  commands.length = 0;
  store.state.status = 'error';
  changed$.next();
  store.state.status = 'connected';
  changed$.next();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(writes(commands).map((cmd) => cmd[1]), ['ui:state']);
  commands.length = 0;
  service.onModuleDestroy();
});

test('same shell with one stale page updates only that page before notifying clients', async () => {
  const { service, commands } = setup({ ...current, pages: [{ id: 'a', rev: 'old' }, { id: 'b', rev: 'b-1' }] });
  await service.sync();
  assert.deepEqual(commands, [
    ['GET', 'ui:revs'],
    ['SET', 'ui:page:a', JSON.stringify({ id: 'a', rev: 'a-1' })],
    ['SET', 'ui:revs', JSON.stringify(current)],
    ['PUBLISH', 'dev:ui:events', JSON.stringify({ type: 'layout.changed', rev: 'shell-1' })],
  ]);
});

test('a removed page is deleted before saving the new revisions', async () => {
  const { service, commands } = setup({ ...current, pages: [...current.pages, { id: 'gone', rev: 'old' }] });
  await service.sync();
  assert.deepEqual(commands[1], ['DEL', 'ui:page:gone']);
  assert.deepEqual(commands[2], ['SET', 'ui:revs', JSON.stringify(current)]);
});

test('invalid page revisions invalidate the entire record', async () => {
  const { service, commands } = setup({ ...current, pages: [{ id: 'a', rev: 'a-1' }, { id: 'b', rev: 2 }] });
  await service.sync();
  assert.deepEqual(writes(commands).map((cmd) => cmd[1]), ['ui:page:a', 'ui:page:b', 'ui:shell', 'ui:revs', 'dev:ui:events']);
});

test('missing ui:revs: pages then index are written once, unchanged revs are not rewritten', async () => {
  const { service, commands, layoutChanged$ } = setup(null);
  await service.sync();
  assert.deepEqual(writes(commands).map(([name, key]) => `${name} ${key}`), ['SET ui:page:a', 'SET ui:page:b', 'SET ui:shell', 'SET ui:revs', 'PUBLISH dev:ui:events']);
  assert.deepEqual(JSON.parse(String(commands.at(-1)?.[2])), { type: 'layout.changed', rev: 'shell-1' });
  commands.length = 0;
  service.onModuleInit();
  layoutChanged$.next();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(writes(commands).map((cmd) => cmd[1]), ['ui:state']);
  commands.length = 0;
  service.onModuleDestroy();
});

test('debounces filtered patches, pairs each event with its snapshot and stops on disconnect', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const { service, batches, patches$, changed$, store } = setup();
  t.after(() => service.onModuleDestroy());
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  service.onModuleInit();
  await flush();
  batches.length = 0;
  patches$.next({ rev: 2, ops: [1] });
  t.mock.timers.tick(400);
  patches$.next({ rev: 3, ops: [2] });
  t.mock.timers.tick(499);
  await flush();
  assert.equal(batches.length, 0);
  t.mock.timers.tick(1);
  await flush();
  assert.deepEqual(batches.shift(), [
    ['SET', 'ui:state', JSON.stringify({ rev: 3, state: {} })],
    ['PUBLISH', 'dev:ui:events', JSON.stringify({ type: 'state.patch', from: 1, rev: 3, ops: [1, 2] })],
  ]);
  t.mock.timers.tick(29_100);
  await flush();
  const at = String(batches[0][0][2]);
  assert.equal(new Date(at).toISOString(), at);
  assert.deepEqual(batches.shift(), [
    ['SET', 'ui:pulse', at, 'EX', 90],
    ['PUBLISH', 'dev:ui:events', JSON.stringify({ type: 'pulse', at })],
  ]);
  patches$.next({ rev: 4, ops: [] });
  store.state.status = 'off';
  changed$.next();
  t.mock.timers.tick(90_000);
  await flush();
  assert.deepEqual(batches, []);
});

test('only one 30s pulse interval; a failed connect schedules one retry timer, cleared on destroy', async () => {
  const timeout = mock.method(globalThis, 'setTimeout');
  const interval = mock.method(globalThis, 'setInterval');
  const fetchMock = mock.method(globalThis, 'fetch', async () => {
    throw new Error('offline');
  });
  try {
    const { service, changed$ } = setup();
    service.onModuleInit();
    changed$.next();
    await service.sync();
    const secrets = { get: () => undefined, save: () => undefined, clear: () => undefined, keys: [] };
    const config = { webUrl: 'https://example.invalid', webStorePrefix: 'macontrol-test' };
    const store = new WebStoreService(config as never, secrets as never);
    assert.equal(await store.connect(), null);
    assert.equal(store.state.status, 'retrying');
    assert.equal(store.state.retry?.attempt, 1);
    service.onModuleDestroy();
    store.onModuleDestroy();
    assert.equal(timeout.mock.callCount(), 1);
    assert.equal(timeout.mock.calls[0].arguments[1], 5_000);
    assert.equal(interval.mock.callCount(), 1);
    assert.equal(interval.mock.calls[0].arguments[1], 30_000);
  } finally {
    timeout.mock.restore();
    interval.mock.restore();
    fetchMock.mock.restore();
  }
});

test('after one failure the link is retrying and later writes make no request', async () => {
  let requests = 0;
  const fetchMock = mock.method(globalThis, 'fetch', async () => {
    requests += 1;
    return new Response(JSON.stringify({ message: 'boom' }), { status: 500 });
  });
  try {
    const saved = new Map<string, string>([['webStoreToken', 'token']]);
    const secrets = { get: (key: string) => saved.get(key), save: () => undefined, clear: () => undefined, keys: [] };
    const store = new WebStoreService({ webUrl: 'https://example.invalid', webStorePrefix: 'p' } as never, secrets as never);
    // Підключення (ручне): токен підходить, перевірка проходить.
    fetchMock.mock.mockImplementationOnce(async () => {
      requests += 1;
      return new Response('{}', { status: 200 });
    });
    assert.equal(await store.connect(), 'token');
    assert.equal(store.state.status, 'connected');
    await assert.rejects(store.exec([['SET', 'k', 'v']]));
    assert.equal(store.state.status, 'retrying');
    assert.ok(store.state.error);
    const before = requests;
    await assert.rejects(store.exec([['SET', 'k', 'v']]));
    await assert.rejects(store.exec([['SET', 'k', 'v']]));
    assert.equal(requests, before);
    store.onModuleDestroy();
  } finally {
    fetchMock.mock.restore();
  }
});

test('a Redis command error inside a successful HTTP response takes the link out of connected', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({ results: [{ error: 'failed' }] }));
  request.mock.mockImplementationOnce(async () => Response.json({ results: [{ result: 1 }] }));
  const secrets = { get: () => 'token', keys: [] };
  const store = new WebStoreService({ webUrl: 'https://example.invalid', webStorePrefix: 'dev' } as never, secrets as never);
  await store.connect();
  assert.equal(store.state.status, 'connected');
  await assert.rejects(store.exec([['SET', 'ui:pulse', 'now', 'EX', 90]]), /failed/);
  assert.equal(store.state.status, 'retrying');
  store.onModuleDestroy();
});
