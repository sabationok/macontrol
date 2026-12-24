import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NEVER } from 'rxjs';
import { AwakeService } from '../src/modules/awake/awake.service';
import { AwakeView } from '../src/modules/awake/awake.view';
import { AWAKE_CHANGES } from '../src/modules/awake/constants/awake-guard-changes';
import { AWAKE_MESSAGING } from '../src/modules/awake/constants/awake-messaging';
import { AWAKE_SETTINGS } from '../src/modules/awake/constants/awake-settings';
import { SESSION_ENDING_NOTIFICATIONS } from '../src/session-ending/constants/session-ending-notifications';
import { declaredModules, indexOf } from './support/declared-fixtures';
import { ModuleDeclarationsService, Settings, UiModule } from '../src/modules/declarations';

const sessions = { changed$: NEVER, findMany: () => [] };
const awake = () => [new AwakeView(sessions as never, {} as never), new AwakeService(sessions as never, sessions as never, {} as never)];

test('the reader builds the Awake module in the shape the old class had', () => {
  const [module] = declaredModules(...awake());
  assert.equal(module.id, 'awake');
  assert.equal(module.title, 'Awake');
  assert.deepEqual(module.icon, { symbol: 'cup.and.saucer.fill', tone: 'orange' });
  assert.deepEqual(module.permissions, ['sleepControl', 'thermalRead']);
  assert.equal(module.settings, AWAKE_SETTINGS);
  assert.deepEqual(module.guardChanges, Object.values(AWAKE_CHANGES));
  assert.equal(module.messaging, AWAKE_MESSAGING);
  assert.equal(module.notifications, SESSION_ENDING_NOTIFICATIONS);
  assert.deepEqual(module.data?.map((source) => [source.name, source.scope]), [['history', 'all'], ['log', 'all']]);
  assert.equal(typeof module.status, 'function');
  for (const method of ['pages', 'view', 'getSession', 'dockMenu', 'onSettingChanged'] as const) assert.equal(typeof module[method], 'function', method);
  assert.equal(module.stateKey, undefined);
  assert.equal(module.parent, undefined);
});

test('a declaration for a module without @UiModule fails the start', () => {
  const [, service] = awake();
  assert.throws(() => new ModuleDeclarationsService(indexOf(service)).modules(), /no @UiModule/);
});

test('the same module declared twice fails the start', () => {
  const [view, service] = awake();
  const second = new AwakeView(sessions as never, {} as never);
  assert.throws(() => new ModuleDeclarationsService(indexOf(view, service, second)).modules(), /Duplicate/);
});

test('a factory-declared settings array is built once across reads', () => {
  let calls = 0;
  const built = [{ type: 'switch', key: 'on', label: 'On', scope: 'local', page: 'p', default: false }] as const;
  @UiModule({ id: 'factory', title: 'Factory', icon: { symbol: 'bolt', tone: 'gray' } })
  @Settings('factory', () => {
    calls += 1;
    return built;
  })
  class FactoryModule {}
  const [module] = declaredModules(new FactoryModule());
  assert.equal(calls, 0);
  assert.equal(module.settings, module.settings);
  assert.equal(calls, 1);
});
