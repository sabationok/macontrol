import assert from 'node:assert/strict';
import test from 'node:test';
import { fromUtf8, generateDeviceKey, matchRoutePattern, plainReadMessage, signPlainRead, verifyPlainRead } from '../src/index.ts';

const device = generateDeviceKey();
const input = { method: 'GET', path: '/items/a?q=1', time: 123, serverKey: 'server' };
const sig = signPlainRead(device.privateKey, input);

test('plain read signs the exact request and server', () => {
  assert.equal(fromUtf8(plainReadMessage(input)), 'mc-plain-read:v1\nGET\n/items/a?q=1\n123\nserver');
  assert.ok(verifyPlainRead(device.publicKey, input, sig));
});

for (const change of [{ path: '/items/b?q=1' }, { path: '/items/a?q=2' }, { method: 'HEAD' }, { serverKey: 'other' }, { time: 124 }]) {
  test(`reject changed ${JSON.stringify(change)}`, () => {
    assert.equal(verifyPlainRead(device.publicKey, { ...input, ...change }, sig), false);
  });
}

test('reject altered or malformed signature', () => {
  for (const bad of [(sig.startsWith('A') ? 'B' : 'A') + sig.slice(1), '!']) {
    assert.equal(verifyPlainRead(device.publicKey, input, bad), false);
  }
});

test('match exact segments, ignoring query only', () => {
  assert.ok(matchRoutePattern('/items', '/items?q=/a'));
  assert.ok(matchRoutePattern('/items/:id/:key', '/items/a.b/42?q=%2f'));
  for (const path of ['/item/1', '/items', '/items/', '/items/a/b', '/items/a/', '/items/a#b', '/items/a\\b',
    '/items/a%2Fb', '/items/%5c', '/items/.', '/items/..', '/items/%2E.', '/items/%2e%2e']) {
    assert.equal(matchRoutePattern('/items/:id', path), false, path);
  }
});
