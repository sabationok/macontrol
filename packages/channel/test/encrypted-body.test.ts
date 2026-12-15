import assert from 'node:assert/strict';
import test from 'node:test';
import {
  deviceBodyKeyFromDevice, deviceBodyKeyFromServer, encodeBase64Url, EncryptedBodyError,
  findEncryptedRoute, generateDeviceKey, generateKeyPair, isEncryptedBody, openBody, sealBody,
  type EncryptionConfig,
} from '../src/index.ts';

const device = generateDeviceKey();
const server = generateKeyPair();
const key = deviceBodyKeyFromDevice(device.privateKey, server.publicKey, 7);
const serverKey = deviceBodyKeyFromServer(server.privateKey, device.publicKey, 7);
const route = { method: 'post', path: '/items/a?q=1' };
const input = { ...route, deviceId: 7, time: 123, plain: 'Привіт 🌍' };
const body = sealBody(key, input);

test('both sides derive the same device-specific key and reject zero ECDH', () => {
  assert.equal(key.length, 32);
  assert.deepEqual(key, serverKey);
  assert.notDeepEqual(key, deviceBodyKeyFromServer(server.privateKey, device.publicKey, 8));
  const zero = encodeBase64Url(new Uint8Array(32));
  assert.throws(() => deviceBodyKeyFromDevice(device.privateKey, zero, 7));
  assert.throws(() => deviceBodyKeyFromServer(server.privateKey, zero, 7));
});

test('round trip uses fresh nonces and accepts old timestamps without replay checks', () => {
  assert.ok(isEncryptedBody(body));
  assert.notEqual(body.n, sealBody(key, input).n);
  assert.equal(openBody(serverKey, { ...route, method: 'POST' }, body), input.plain);
  assert.equal(openBody(serverKey, route, body), input.plain);
  assert.equal(openBody(serverKey, route, sealBody(key, { ...input, plain: '' })), '');
});

test('authentication binds method, path including query, device, time and ciphertext', () => {
  for (const change of [{ method: 'PUT' }, { path: '/items/b?q=1' }, { path: '/items/a?q=2' }]) {
    assert.throws(() => openBody(key, { ...route, ...change }, body), EncryptedBodyError);
  }
  const c = (body.c[0] === 'A' ? 'B' : 'A') + body.c.slice(1);
  for (const change of [{ d: 8 }, { t: 124 }, { c }]) {
    assert.throws(() => openBody(key, route, { ...body, ...change }), EncryptedBodyError);
  }
});

test('rejects malformed or oversized envelopes', () => {
  for (const value of [null, [], {}, 'bad', ...[
    { v: 2 }, { d: 0 }, { d: -1 }, { d: 1.5 }, { d: 2 ** 53 }, { t: 2 ** 53 }, { t: 0.1 },
    { n: body.n.slice(1) }, { n: '+'.repeat(32) }, { c: 1 }, { c: '' }, { c: 'A'.repeat(2 ** 20 + 2) },
    { extra: true },
  ].map((change) => ({ ...body, ...change }))]) {
    assert.equal(isEncryptedBody(value), false);
  }
  assert.throws(() => openBody(key, route, { ...body, n: '' }), EncryptedBodyError);
});

test('route lookup ignores query and rejects traversal and encoded separators', () => {
  const pattern = { method: 'Post', path: '/items/:id' };
  const config: EncryptionConfig = { v: 1, serverKey: server.publicKey, http: [pattern], ws: [], events: [] };
  assert.equal(findEncryptedRoute(config, 'post', '/items/a?q=%2f'), pattern);
  assert.equal(findEncryptedRoute(config, 'GET', route.path), undefined);
  for (const id of ['', '..', '.%2E', '%2e%2e', 'a%2fb', '%2F', '%5c']) {
    assert.equal(findEncryptedRoute(config, 'POST', '/items/' + id), undefined);
  }
});
