import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { describe, it } from 'node:test';
import ts from 'typescript';
import type { StoreRedis } from '../src/server/store/store-redis.vercel.ts';
import { touchKey } from '../src/server/store/store-commands.ts';

// Match Next's server-only condition and compile workspace TypeScript that
// uses enums or parameter properties, which Node's strip-only mode cannot load.
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'server-only') {
      return nextResolve(specifier, { ...context, conditions: [...context.conditions, 'react-server'] });
    }
    if (context.parentURL?.includes('/src/') && specifier.startsWith('./') && !specifier.endsWith('.ts')) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith('/store-service.vercel.ts') || /\/packages\/contracts\/src\/.*\.ts$/.test(url)) {
      return {
        format: 'module',
        shortCircuit: true,
        source: ts.transpileModule(readFileSync(new URL(url), 'utf8'), {
          compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
        }).outputText,
      };
    }
    return nextLoad(url, context);
  },
});
const { StoreService, StoreHttpError } = await import('../src/server/store/store-service.vercel.ts');
const { buildManifest } = await import('../src/server/portal/manifest.vercel.ts');
const { STORE_UI_MAX_PAGES, WEB_PORTAL_HTTP_ROUTES } = await import('@macontrol/contracts');
hooks.deregister();

describe('buildManifest', () => {
  const url = 'https://macontrol.example';
  it('omits the store in preview even when Redis is configured', () => {
    const manifest = buildManifest('preview', url, '1.2.3', true);
    assert.equal(manifest.name, 'MaControl (Preview)');
    assert.equal(manifest.store, null);
  });

  it('advertises HTTP routes and limits when the store is configured', () => {
    assert.deepEqual(buildManifest('dev', url, '1.2.3', true), {
      manifest: 1, project: 'macontrol', name: 'MaControl (Dev)', stage: 'dev', url, version: '1.2.3',
      store: { kind: 'http', routes: WEB_PORTAL_HTTP_ROUTES, limits: { bodyBytes: 3_500_000, pages: 200 }, ttlDays: 90 },
      transports: [],
    });
    assert.equal(buildManifest('production', url, '1.2.3', false).store, null);
  });
});

const meta = { name: 'dev', passwordHash: '', ttlSeconds: 90 * 86400, createdAt: '' };
const ROOT = 'macontrol:store:data:dev:';
const revsKey = ROOT + 'ui:revs';
type Command = Parameters<StoreRedis['command']>[0];

function fakeStore(revs: string[] = []) {
  const writes: Command[][] = [];
  const direct: Command[] = [];
  const redis: StoreRedis = {
    isConfigured: true,
    async command<T>(command: Command) {
      direct.push(command);
      return 1 as T;
    },
    async pipeline(commands) {
      writes.push(commands);
      return commands.map(([name]) => ({ result: name === 'HGETALL' ? revs : 1 }));
    },
  };
  return { service: new StoreService(redis), writes, direct };
}

describe('StoreService UI publication', () => {
  it('writes pages before shell, state and alive, then returns parsed revs', async () => {
    const { service, writes } = fakeStore(['page:home', 'p1', 'shell', 's1', 'state', '12']);
    const page = { id: 'home', rev: 'p1' };
    const shell = { rev: 's1' };
    const state = { rev: 12 };
    const alive = { at: '2026-12-10T00:00:00Z', every: 5 };
    const result = await service.publishUi(meta, { pages: { home: page, removed: null }, shell, state, alive });
    assert.deepEqual(writes, [[
      ['SET', ROOT + 'ui:page:home', JSON.stringify(page), 'EX', meta.ttlSeconds],
      ['HSET', revsKey, 'page:home', 'p1'],
      ['DEL', ROOT + 'ui:page:removed'],
      ['HDEL', revsKey, 'page:removed'],
      ['SET', ROOT + 'ui:shell', JSON.stringify(shell), 'EX', meta.ttlSeconds],
      ['HSET', revsKey, 'shell', 's1'],
      ['SET', ROOT + 'ui:state', JSON.stringify(state), 'EX', meta.ttlSeconds],
      ['HSET', revsKey, 'state', 12],
      ['SET', ROOT + 'ui:alive', JSON.stringify(alive), 'EX', 13],
      touchKey(revsKey, meta.ttlSeconds),
      ['HGETALL', revsKey],
    ]]);
    assert.deepEqual(result, { revs: { shell: 's1', state: 12, pages: { home: 'p1' } } });
  });

  it('keeps an untimed heartbeat persistent and removes it independently', async () => {
    const { service, writes, direct } = fakeStore();
    const alive = { at: '2026-12-10T00:00:00Z', every: null };
    await service.publishUi(meta, { alive });
    assert.deepEqual(writes[0][0], ['SET', ROOT + 'ui:alive', JSON.stringify(alive)]);
    await service.exec(meta, { commands: [['GET', 'ui:alive']] });
    assert.deepEqual(writes[1], [['GET', ROOT + 'ui:alive']]);
    assert.deepEqual(await service.uiRevs(meta), { shell: null, state: null, pages: {} });
    await service.dropAlive(meta);
    assert.deepEqual(direct, [['DEL', ROOT + 'ui:alive']]);
  });

  it('rejects too many pages with 413 before issuing Redis commands', async () => {
    const { service, writes } = fakeStore();
    const pages = Object.fromEntries(Array.from({ length: STORE_UI_MAX_PAGES + 1 }, (_, i) => [`page-${i}`, null]));
    await assert.rejects(service.publishUi(meta, { pages }),
      (error) => error instanceof StoreHttpError && error.status === 413 && error.code === 'PAYLOAD_TOO_LARGE');
    assert.deepEqual(writes, []);
  });
});
