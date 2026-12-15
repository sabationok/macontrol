import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { Subject } from 'rxjs';
import { UiSyncService } from '../src/presence/services/ui-sync.service';
import { WebStoreService } from '../src/web-store/services/web-store.service';

type Command = [string, ...(string | number)[]];

function setup(initialRev: string | null) {
  let storedShellRev = initialRev;
  const commands: Command[] = [];
  const batches: Command[][] = [];
  const changed$ = new Subject<void>();
  const store = {
    state: { status: 'connected', prefix: 'dev' },
    changed$,
    exec: async (batch: Command[]) => {
      batches.push(batch);
      commands.push(...batch);
      for (const command of batch) if (command[0] === 'SET' && command[1] === 'ui:shell') storedShellRev = JSON.parse(String(command[2])).rev;
      return {
        results: batch.map((command) => ({
          result: command[0] === 'GET' && storedShellRev ? JSON.stringify({ rev: storedShellRev }) : null,
        })),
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

test('same stored index rev: only state is written, also after a reconnect', async () => {
  const { service, commands, changed$, store } = setup('shell-1');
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

test('different stored index rev: pages then index are written once, unchanged revs are not rewritten', async () => {
  const { service, commands, layoutChanged$ } = setup('old');
  await service.sync();
  assert.deepEqual(writes(commands).map(([name, key]) => `${name} ${key}`), ['SET ui:page:a', 'SET ui:page:b', 'SET ui:shell', 'PUBLISH dev:ui:events']);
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
  const { service, batches, patches$, changed$, store } = setup('shell-1');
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

test('only one 30s pulse interval and no retries on failed connect', async () => {
  const timeout = mock.method(globalThis, 'setTimeout');
  const interval = mock.method(globalThis, 'setInterval');
  const fetchMock = mock.method(globalThis, 'fetch', async () => {
    throw new Error('offline');
  });
  try {
    const { service, changed$ } = setup('shell-1');
    service.onModuleInit();
    changed$.next();
    await service.sync();
    const secrets = { get: () => undefined, save: () => undefined, clear: () => undefined, keys: [] };
    const config = { webUrl: 'https://example.invalid', webStorePrefix: 'macontrol-test' };
    const store = new WebStoreService(config as never, secrets as never);
    assert.equal(await store.connect(), null);
    assert.equal(store.state.status, 'off');
    service.onModuleDestroy();
    assert.equal(timeout.mock.callCount(), 0);
    assert.equal(interval.mock.callCount(), 1);
    assert.equal(interval.mock.calls[0].arguments[1], 30_000);
  } finally {
    timeout.mock.restore();
    interval.mock.restore();
    fetchMock.mock.restore();
  }
});

test('after one failure the link is off and later writes make no request', async () => {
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
    assert.equal(store.state.status, 'off');
    assert.ok(store.state.error);
    const before = requests;
    await assert.rejects(store.exec([['SET', 'k', 'v']]));
    await assert.rejects(store.exec([['SET', 'k', 'v']]));
    assert.equal(requests, before);
  } finally {
    fetchMock.mock.restore();
  }
});

test('a Redis command error inside a successful HTTP response switches the link off', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({ results: [{ error: 'failed' }] }));
  request.mock.mockImplementationOnce(async () => Response.json({ results: [{ result: 1 }] }));
  const secrets = { get: () => 'token', keys: [] };
  const store = new WebStoreService({ webUrl: 'https://example.invalid', webStorePrefix: 'dev' } as never, secrets as never);
  await store.connect();
  assert.equal(store.state.status, 'connected');
  await assert.rejects(store.exec([['SET', 'ui:pulse', 'now', 'EX', 90]]), /failed/);
  assert.equal(store.state.status, 'off');
});
