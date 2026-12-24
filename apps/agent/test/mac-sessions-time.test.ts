import assert from 'node:assert/strict';
import { test } from 'node:test';
import { API_ERROR_CODES, AppException } from '../src/common/app-exception';
import { AwakeBot } from '../src/modules/awake/awake.bot';
import { SleepBot } from '../src/modules/sleep/sleep.bot';
import type { ModuleContext } from '../src/modules/types/module-manifest';
import { MacSessionsService } from '../src/mac-sessions/mac-sessions.service';
import type { AwakeSession, SleeperSession } from '../src/mac-sessions/types/mac-session.types';

type Dependencies = ConstructorParameters<typeof MacSessionsService>;
type PluginConfig = Parameters<Dependencies[2]['configurePlugin']>[0];

const startedAt = new Date(2026, 11, 16, 10).toISOString();
const initialEnd = new Date(2026, 11, 16, 11).toISOString();
const awake = { startedAt, until: initialEnd, duration: '1h', source: 'mac', guardRev: 1 } satisfies AwakeSession;
const sleeper = { startedAt, sleepAt: initialEnd, minutes: 60, source: 'mac', guardRev: 1 } satisfies SleeperSession;

function setup(session: AwakeSession | SleeperSession | null, allowed = true) {
  const writes: (AwakeSession | SleeperSession)[] = [];
  const plans: PluginConfig[] = [];
  const published: Parameters<Dependencies[1]['setSessionFields']>[0][] = [];
  const logs: string[] = [];
  const service = new MacSessionsService(
    { standalone: true } as Dependencies[0],
    {
      logs$: { next: ({ text }: { text: string }) => logs.push(text) },
      setSessionFields: (fields: (typeof published)[number]) => published.push(fields),
    } as unknown as Dependencies[1],
    { configurePlugin: (plan: PluginConfig) => plans.push(plan), guardLeases: [] } as unknown as Dependencies[2],
    { set: (_module: string, _key: string, raw: string) => writes.push(JSON.parse(raw)) } as unknown as Dependencies[3],
    {
      allowed: (module: string, permission: string) => {
        assert.equal(module, 'awake');
        assert.equal(permission, 'sleepControl');
        return allowed;
      },
    } as Dependencies[4],
    {
      sessionSetting: () => 'off',
      context: () => ({ setting: () => 20 }),
    } as unknown as Dependencies[5],
    {} as Dependencies[6],
    {} as Dependencies[7],
  );
  // Стан, який сервіс завантажує зі сховища при старті, без підписок та воркера.
  if (session) Object.assign(service, 'until' in session
    ? { _awake: { ...session }, _guardRev: session.guardRev }
    : { _sleeper: { ...session }, _guardRev: session.guardRev });
  return { service, writes, plans, published, logs };
}

test('extend moves a running Awake end from its current deadline and publishes it to the worker', async () => {
  const { service, writes, plans, published, logs } = setup(awake);
  const expected = new Date(2026, 11, 16, 11, 30).toISOString();
  await Promise.all([service.extend('awake', 15, 'web'), service.extend('awake', 15, 'web')]);
  assert.equal(service.session('awake')?.endsAt, expected);
  assert.equal(writes.length, 2);
  assert.ok(writes[1].guardRev! > writes[0].guardRev!);
  assert.equal((writes[1] as AwakeSession).until, expected);
  const plan = plans.filter(({ id }) => id === 'awake').at(-1);
  assert.equal((plan?.config as { session: { until: string } }).session.until, expected);
  assert.equal(published.at(-1)?.until, expected);
  assert.match(logs.at(-1)!, /event=extend .* minutes=15 source=web/);
});

test('extend increases the remainder of a paused Sleeper session', async () => {
  const { service, writes, plans, logs } = setup({ ...sleeper, pausedAt: startedAt, remainingSeconds: 240 });
  await service.extend('sleep', 20, 'mac');
  assert.equal(service.session('sleep')?.remainingSeconds, 1440);
  assert.equal(service.session('sleep')?.endsAt, null);
  assert.equal((writes[0] as SleeperSession).sleepAt, initialEnd);
  assert.equal(writes[0].remainingSeconds, 1440);
  assert.deepEqual(plans.find(({ id }) => id === 'sleeper')?.config?.session, null);
  assert.match(logs[0], /event=sleep\.extend remaining=1440 minutes=20 source=mac/);
});

const invalidValue = { innerCode: API_ERROR_CODES.invalidValue };

test('extend rejects unsupported minutes with INVALID_VALUE, nothing is saved or published', async () => {
  const { service, writes, plans, logs } = setup(awake);
  for (const minutes of [0, -15, 15.5, 45, 60, 120, NaN]) await assert.rejects(service.extend('awake', minutes, 'web'), invalidValue);
  assert.equal(service.session('awake')?.endsAt, initialEnd);
  assert.equal(writes.length, 0);
  assert.equal(plans.length, 0);
  assert.equal(logs.length, 0);
});

test('the Awake and Sleeper actions answer INVALID_VALUE to the client for a bad value', async () => {
  const cases = [
    { bot: new AwakeBot(), module: 'awake', session: awake },
    { bot: new SleepBot(), module: 'sleep', session: sleeper },
  ] as const;
  for (const { bot, module, session } of cases) {
    const { service, writes } = setup(session);
    const ctx = {
      extendSession: (minutes: number, source: string) => service.extend(module, minutes, source as 'web'),
    } as unknown as ModuleContext;
    for (const raw of [undefined, '15', 45]) {
      await assert.rejects(bot.extend(raw, ctx, 'web'), (error: unknown) => error instanceof AppException && error.innerCode === 'INVALID_VALUE');
    }
    assert.equal(writes.length, 0);
  }
});

test('time changes refuse missing sessions and honor the Awake sleep permission', async () => {
  const missing = setup(null);
  const denied = setup(awake, false);
  for (const { service, writes, plans } of [missing, denied]) {
    await service.extend('awake', 30, 'web');
    assert.equal(writes.length, 0);
    assert.equal(plans.length, 0);
  }
  assert.match(missing.logs[0], /немає сесії/);
  assert.match(denied.logs[0], /Керування сном вимкнено/);
});
