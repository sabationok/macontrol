import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import type { DiscoveryService } from '@nestjs/core';
import type { PairingConfirmAdapterManifest } from '../src/devices/types/pairing-confirm-adapter.types';
import { MigrationContext, SqliteDataSource } from '@my-nestjs-kit/sqlite';
import { baselineMigration } from '../src/database/migrations/2026-11-23-001-baseline.migration';
import { devicesViaMigration } from '../src/database/migrations/2026-11-23-003-devices-via.migration';
import { devicePublicKeyMigration } from '../src/database/migrations/2026-12-15-036-device-public-key.migration';
import { devicesLabelMigration } from '../src/database/migrations/2026-12-10-022-devices-label.migration';
import { deviceControlMigration } from '../src/database/migrations/2026-12-11-031-device-control.migration';
import { linkedProfilesMigration } from '../src/database/migrations/2026-12-11-032-linked-profiles.migration';
import { deviceSessionMigration } from '../src/database/migrations/2026-12-11-033-device-session.migration';
import { DevicesRepository } from '../src/devices/repositories/devices.repository';
import { PairingService } from '../src/devices/services/pairing.service';
import { LinkedProfilesRepository } from '../src/devices/repositories/linked-profiles.repository';
import { LinkedProfilesService } from '../src/devices/services/linked-profiles.service';

function setup(t: TestContext, adapters: PairingConfirmAdapterManifest[] = []) {
  const db = new SqliteDataSource({ path: ':memory:' });
  t.after(() => db.close());
  const ctx = new MigrationContext(db);
  for (const migration of [baselineMigration, devicesViaMigration, devicesLabelMigration, deviceControlMigration, linkedProfilesMigration, deviceSessionMigration, devicePublicKeyMigration]) {
    migration.up(ctx);
  }
  const discovery = { getProviders: () => adapters.map((instance) => ({ instance })) } as unknown as DiscoveryService;
  return {
    pairing: new PairingService(new DevicesRepository(db), discovery),
    profiles: new LinkedProfilesService(new LinkedProfilesRepository(db)),
  };
}

test('повторний апдейт оновлює профіль і зберігає блокування', (t) => {
  const { profiles } = setup(t);
  const user = { adapter: 'telegram' as const, externalId: 2 ** 40, name: 'Олена', username: 'before' };
  profiles.touch(user);
  const [before] = profiles.list('telegram');
  profiles.setBlocked('telegram', before.id, true);
  profiles.touch({ ...user, username: null, name: 'Олена Коваль' });
  const [after] = profiles.list('telegram');
  assert.equal(profiles.list('telegram').length, 1);
  assert.equal(after.id, before.id);
  assert.equal(after.externalId, user.externalId);
  assert.equal(after.name, 'Олена Коваль');
  assert.equal(after.username, null);
  assert.equal(after.firstSeenAt, before.firstSeenAt);
  assert.equal(profiles.isBlocked('telegram', user.externalId), true);
  profiles.setBlocked('telegram', after.id, false);
  assert.equal(profiles.isBlocked('telegram', user.externalId), false);
});

test('код приймає одну заявку, а профіль може мати кілька пристроїв', async (t) => {
  const { pairing } = setup(t);
  const claimant = { adapter: 'telegram' as const, externalId: 2, name: 'Гість', username: null };
  const answered: string[] = [];
  const subscription = pairing.events$.subscribe((event) => {
    if (event.type === 'approved' || event.type === 'denied') answered.push(event.requestId);
  });
  t.after(() => subscription.unsubscribe());
  for (const client of ['phone', 'laptop']) {
    const { requestId, code } = pairing.requestByCode(null, client);
    assert.equal(pairing.claim({ code, claimant, isOwner: false }).status, 'claimed');
    assert.equal(pairing.claim({ code, claimant, isOwner: false }).status, 'notFound');
    assert.equal(pairing.claim({ code, claimant: { ...claimant, externalId: 3 }, isOwner: false }).status, 'notFound');
    pairing.approve(requestId);
    assert.equal(answered.at(-1), requestId);
  }
  const devices = pairing.devicesByProfile('telegram', claimant.externalId);
  assert.equal(pairing.countByProfile('telegram', claimant.externalId), 2);
  assert.equal(devices.every((device) => device.controlAllowedAt === null), true);
  assert.equal(await pairing.revoke(devices[0].id), true);
  assert.equal(pairing.countByProfile('telegram', claimant.externalId), 1);
});

test('глобальний ліміт закриває заявки гостей на десять хвилин і пропускає власника', (t) => {
  const { pairing } = setup(t);
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const claimant = { adapter: 'telegram' as const, externalId: 2, name: 'Гість', username: null };
  for (let i = 0; i < 21; i++) {
    assert.equal(pairing.claim({ code: '000000', claimant: { ...claimant, externalId: 10 + i }, isOwner: false }).status, 'notFound');
  }
  const ownerRequest = pairing.requestByCode(null, 'owner');
  const visitorRequest = pairing.requestByCode(null, 'visitor');
  assert.equal(pairing.claim({ code: visitorRequest.code, claimant, isOwner: false }).status, 'notFound');
  assert.equal(pairing.claim({ code: ownerRequest.code, claimant: { ...claimant, externalId: 1 }, isOwner: true }).status, 'approved');
  assert.ok(pairing.devicesByProfile('telegram', 1)[0].controlAllowedAt);
  now += 10 * 60 * 1000;
  const nextRequest = pairing.requestByCode(null, 'visitor');
  assert.equal(pairing.claim({ code: nextRequest.code, claimant, isOwner: false }).status, 'claimed');
});

test('міграції 031 і 032 відкочуються й застосовуються знову', (t) => {
  const db = new SqliteDataSource({ path: ':memory:' });
  t.after(() => db.close());
  const ctx = new MigrationContext(db);
  for (const migration of [baselineMigration, devicesViaMigration, devicesLabelMigration]) migration.up(ctx);
  const migrations = [deviceControlMigration, linkedProfilesMigration];
  for (const migration of migrations) migration.up(ctx);
  for (const migration of [...migrations].reverse()) migration.down?.(ctx);
  assert.throws(() => new LinkedProfilesRepository(db).findOne({ id: 1 }), /no such table/);
  assert.throws(() => new DevicesRepository(db).findOne({ id: 1 }, { select: ['externalId'] }), /no such column|no column/);
  for (const migration of migrations) migration.up(ctx);
  assert.equal(new LinkedProfilesRepository(db).findOne({ id: 1 }), null);
  assert.equal(new DevicesRepository(db).findOne({ id: 1 }, { select: ['externalId'] }), null);
});

test('відповідь містить зареєстровані й доступні способи підтвердження', (t) => {
  let available = false;
  const { pairing } = setup(t, [{
    adapter: 'telegram',
    confirmation: (code) => available ? {
      title: 'Telegram',
      hint: 'Надішли код боту.',
      link: code ? `https://t.me/macontrol_bot?start=pair-${code}` : undefined,
    } : null,
  }]);
  assert.deepEqual(pairing.confirmations().map(({ adapter }) => adapter), ['mac']);
  available = true;
  assert.deepEqual(pairing.confirmations().map(({ adapter }) => adapter), ['mac', 'telegram']);
  const { code, confirm } = pairing.requestByCode(null, 'browser');
  assert.equal(confirm[1].link, `https://t.me/macontrol_bot?start=pair-${code}`);
});

test('підтвердження провайдером створює запит Tailscale з одноразовим результатом', (t) => {
  const { pairing } = setup(t, [{
    adapter: 'telegram',
    confirmation: (code) => ({ title: 'Telegram', hint: code ?? '' }),
  }]);
  assert.throws(() => pairing.requestByProvider(null, 'mac'), /provider is unavailable/);
  assert.throws(() => pairing.requestByProvider(null, 'unknown'), /provider is unavailable/);

  const { requestId, code, confirm } = pairing.requestByProvider(null, 'telegram');
  assert.match(code, /^\d{6}$/);
  assert.deepEqual(confirm.map(({ adapter }) => adapter), ['telegram']);
  assert.deepEqual(pairing.poll(requestId), { status: 'pending' });

  const claimant = { adapter: 'telegram' as const, externalId: 1, name: 'Власник', username: null };
  assert.equal(pairing.claim({ code, claimant, isOwner: true }).status, 'approved');
  const result = pairing.poll(requestId);
  assert.equal(result.status, 'approved');
  if (result.status === 'approved') assert.equal(result.via, 'tailnet');
  assert.deepEqual(pairing.poll(requestId), { status: 'expired' });
});
