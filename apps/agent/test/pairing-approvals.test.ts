import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Request } from 'express';
import type { DevicePairing } from '@macontrol/contracts';
import { PairingApprovalsService } from '../src/devices/services/pairing-approvals.service';

type Mode = 'off' | 'control' | 'signed-in';

/** LAN-запит з принципалом; `principal: null` — без входу. */
const lanRequest = (principal: unknown) =>
  ({ socket: { localPort: 47801, remoteAddress: '192.168.1.20' }, headers: { host: '192.168.1.5:47801' }, auth: principal ? { principal } : undefined }) as unknown as Request;

function service(mode: Mode, opts: { control?: boolean; link?: DevicePairing } = {}) {
  const answered: string[] = [];
  const pairing = {
    controlAllowed: () => opts.control ?? false,
    pendingRequests: () => [{ id: 'r1' }],
    approve: (id: string, grantControl?: boolean) => answered.push(`approve:${id}:${grantControl}`),
    deny: (id: string) => answered.push(`deny:${id}`),
    resetCodes: () => answered.push('reset'),
  };
  const link = opts.link ?? { url: 'http://192.168.1.5:47801/app/pair/#p=x', expiresAt: '2026-12-24T12:00:00Z' };
  const bridge = { snapshot: () => ({ requests: [{ id: 'r1' }], pairing: { local: link, tailnet: link, remote: link } }) };
  const entryLogin = { effective: () => ({ approveDevices: mode }) };
  const svc = new PairingApprovalsService({ tailnetPort: 47803 } as never, pairing as never, bridge as never, entryLogin as never);
  return { svc, answered };
}

const web = { kind: 'web', deviceId: 7, sessionId: 's' };

test('who may answer: setting of the entry point decides, the agent always may', () => {
  assert.equal(service('off').svc.allowed(lanRequest({ kind: 'agent' })), true);
  assert.equal(service('signed-in').svc.allowed(lanRequest(null)), false);
  assert.equal(service('off').svc.allowed(lanRequest(web)), false);
  assert.equal(service('control').svc.allowed(lanRequest(web)), false);
  assert.equal(service('control', { control: true }).svc.allowed(lanRequest(web)), true);
  assert.equal(service('signed-in').svc.allowed(lanRequest(web)), true);
});

test('snapshot: not allowed gives a note and nothing else; no channel gives the reason text', () => {
  const denied = service('off').svc.snapshot(lanRequest(web));
  assert.equal(denied.allowed, false);
  assert.deepEqual(denied.requests, []);
  assert.equal(denied.link, null);
  assert.ok(denied.note);
  const none = service('signed-in', { link: { url: null, reason: 'noNetwork' } }).svc.snapshot(lanRequest(web));
  assert.equal(none.allowed, true);
  assert.match(none.note ?? '', /не в мережі/);
  const ok = service('signed-in').svc.snapshot(lanRequest(web));
  assert.equal(ok.note, null);
  assert.equal(ok.requests.length, 1);
});

test('answer: pending request goes to PairingService, a gone one is 404, a forbidden browser is 403', () => {
  const { svc, answered } = service('signed-in');
  svc.answer(lanRequest(web), 'r1', true);
  assert.deepEqual(answered, ['approve:r1:false']);
  assert.throws(() => svc.answer(lanRequest(web), 'gone', false), (error: { status: number }) => error.status === 404);
  assert.throws(() => service('off').svc.answer(lanRequest(web), 'r1', true), (error: { status: number }) => error.status === 403);
});
