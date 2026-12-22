// TEMP my-nestjs-kit shim — target: @my-nestjs-kit/discovery
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Inject, Injectable, Module, Provider, Scope } from '@nestjs/common';
import { DiscoveryService, NestFactory } from '@nestjs/core';
import {
  createCapabilityDecorator, createMethodCapability, DiscoveryIndexService, DiscoveryModule,
} from '@my-nestjs-kit/discovery';

const Adapter = createCapabilityDecorator<{ label: string }>('adapter');
const Health = createMethodCapability('health');

@Adapter('first', { label: 'First' })
class First {
  private readonly prefix = 'first';

  @Health('first.health')
  status(suffix: string) { return this.prefix + suffix; }
}

@Adapter('second', { label: 'Second' })
class Second {}

function start(...providers: Provider[]) {
  @Module({ imports: [DiscoveryModule], providers })
  class TestModule {}
  return NestFactory.createApplicationContext(TestModule, { logger: false, abortOnError: false });
}

test('indexes class providers and binds method keys, skipping aliases and unresolved providers', async (t) => {
  @Injectable({ scope: Scope.REQUEST })
  @Adapter('request', { label: 'Request' })
  class RequestOnly {}

  const app = await start(First, Second, RequestOnly, { provide: 'alias', useExisting: First },
    { provide: 'value', useValue: new First() }, { provide: 'factory', useFactory: () => new First() });
  t.after(() => app.close());
  const index = app.get(DiscoveryIndexService);
  assert.deepEqual(index.capabilities(), ['adapter', 'health']);
  assert.deepEqual(index.owners('adapter'), ['first', 'second']);
  assert.equal(index.get('adapter', 'first')?.instance, app.get(First));
  assert.deepEqual(index.get('adapter', 'second')?.value, { label: 'Second' });
  const status = index.method('health', 'first.health');
  assert.equal(status?.('!'), 'first!');
  assert.equal(index.method('health', 'missing'), undefined);
});

test('duplicate owner fails bootstrap with both class names', async () => {
  @Adapter('first', { label: 'Duplicate' })
  class Other {}
  await assert.rejects(start(First, Other), /adapter.*first.*First.*Other/);
});

test('duplicate method key fails bootstrap with both class names', async () => {
  class Other {
    @Health('first.health')
    status() {}
  }
  await assert.rejects(start(First, Other), /health.*first\.health.*First.*Other/);
});

test('first read during module init, bootstrap and subsequent reads share one scan', async (t) => {
  const scan = t.mock.method(DiscoveryService.prototype, 'getProviders');
  @Injectable()
  class Reader {
    constructor(@Inject(DiscoveryIndexService) private readonly index: DiscoveryIndexService) {}
    onModuleInit() {
      assert.equal(scan.mock.callCount(), 0);
      assert.deepEqual(this.index.owners('adapter'), ['first']);
      assert.equal(scan.mock.callCount(), 1);
    }
  }
  const app = await start(First, Reader);
  t.after(() => app.close());
  assert.ok(app.get(DiscoveryIndexService).get('adapter', 'first'));
  assert.equal(scan.mock.callCount(), 1);
});
