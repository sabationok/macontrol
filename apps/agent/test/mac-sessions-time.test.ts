import assert from 'node:assert/strict';
import { test } from 'node:test';
import { API_ERROR_CODES, AppException } from '../src/common/app-exception';
import { nextOccurrence } from '../src/mac-sessions/helpers/next-occurrence';
import { AwakeBot } from '../src/modules/awake/awake.bot';
import { SleepBot } from '../src/modules/sleep/sleep.bot';
import type { ModuleContext } from '../src/modules/types/mac-module';
import { MacSessionsService } from '../src/mac-sessions/mac-sessions.service';
import type { AwakeSession, SleeperSession } from '../src/mac-sessions/types/mac-session.types';

type Dependencies = ConstructorParameters<typeof MacSessionsService>;
type PluginConfig = Parameters<Dependencies[2]['configurePlugin']>[0];

const startedAt = new Date(2026, 11, 16, 10).toISOString();
const endAt = new Date(2026, 11, 16, 11).toISOString();
const awake = { startedAt, until: endAt, duration: '1h', source: 'mac', guardRev: 1 } satisfies AwakeSession;
const sleeper = { startedAt, sleepAt: endAt, minutes: 60, source: 'mac', guardRev: 1 } satisfies SleeperSession;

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
  await service.extend('sleep', 60, 'mac');
  assert.equal(service.session('sleep')?.remainingSeconds, 3840);
  assert.equal(service.session('sleep')?.endsAt, null);
  assert.equal((writes[0] as SleeperSession).sleepAt, endAt);
  assert.equal(writes[0].remainingSeconds, 3840);
  assert.deepEqual(plans.find(({ id }) => id === 'sleeper')?.config?.session, null);
  assert.match(logs[0], /event=sleep\.extend remaining=3840 minutes=60 source=mac/);
});

const invalidValue = { innerCode: API_ERROR_CODES.invalidValue };

test('time changes reject unsupported minutes and malformed times with INVALID_VALUE, nothing is saved or published', async () => {
  const { service, writes, plans, logs } = setup(awake);
  for (const minutes of [0, -15, 15.5, 45, NaN]) await assert.rejects(service.extend('awake', minutes, 'web'), invalidValue);
  for (const value of ['25:00', '9:30', '', '12:60']) await assert.rejects(service.setEndAt('awake', value, 'web'), invalidValue);
  assert.equal(service.session('awake')?.endsAt, endAt);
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
      setSessionEndAt: (hhmm: string, source: string) => service.setEndAt(module, hhmm, source as 'web'),
    } as unknown as ModuleContext;
    for (const raw of [undefined, '15', 45]) {
      await assert.rejects(bot.extend(raw, ctx, 'web'), (error: unknown) => error instanceof AppException && error.innerCode === 'INVALID_VALUE');
    }
    for (const raw of [undefined, 1230, '24:00']) {
      await assert.rejects(bot.endAt(raw, ctx, 'web'), (error: unknown) => error instanceof AppException && error.innerCode === 'INVALID_VALUE');
    }
    assert.equal(writes.length, 0);
  }
});

test('time changes refuse missing sessions and honor the Awake sleep permission', async () => {
  const missing = setup(null);
  const denied = setup(awake, false);
  for (const { service, writes, plans } of [missing, denied]) {
    await service.extend('awake', 120, 'web');
    await service.setEndAt('awake', '12:00', 'web');
    assert.equal(writes.length, 0);
    assert.equal(plans.length, 0);
  }
  assert.match(missing.logs[0], /немає сесії/);
  assert.match(missing.logs[1], /немає сесії/);
  assert.match(denied.logs[0], /Керування сном вимкнено/);
  assert.match(denied.logs[1], /Керування сном вимкнено/);
});

test('setEndAt updates a running Sleeper and replaces a paused Awake remainder', async ({ mock }) => {
  mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 16, 10, 0, 40) });
  const running = setup(sleeper);
  const paused = setup({ ...awake, pausedAt: startedAt, remainingSeconds: 90 });
  await running.service.setEndAt('sleep', '10:01', 'web');
  await paused.service.setEndAt('awake', '10:01', 'web');
  const expected = new Date(2026, 11, 16, 10, 1).toISOString();
  assert.equal(running.published[0].sleepAt, expected);
  assert.equal((running.writes[0] as SleeperSession).sleepAt, expected);
  assert.equal(paused.service.session('awake')?.remainingSeconds, 20);
  assert.equal((paused.writes[0] as AwakeSession).until, endAt);
  assert.match(paused.logs[0], /event=endAt remaining=20 value=10:01 source=web/);
});

test('nextOccurrence uses local time and clears seconds and milliseconds', () => {
  const now = new Date(2026, 11, 16, 10, 30, 45, 500);
  assert.deepEqual(nextOccurrence('10:31', now), new Date(2026, 11, 16, 10, 31));
  assert.deepEqual(now, new Date(2026, 11, 16, 10, 30, 45, 500));
});

test('nextOccurrence rolls equal and past times into tomorrow', () => {
  const now = new Date(2026, 11, 31, 10, 30);
  assert.deepEqual(nextOccurrence('10:30', now), new Date(2027, 0, 1, 10, 30));
  assert.deepEqual(nextOccurrence('08:01', now), new Date(2027, 0, 1, 8, 1));
});

test('nextOccurrence rejects malformed times', () => {
  for (const value of ['24:00', '12:60', '9:30', '12:30:00', ' 12:30', '12:30\n', '']) {
    assert.equal(nextOccurrence(value, new Date()), null);
  }
});
