import assert from 'node:assert/strict';
import test from 'node:test';
import {
  deviceBodyKeyFromDevice, deviceBodyKeyFromServer, encodeBase64Url, EncryptedBodyError,
  generateDeviceKey, generateKeyPair, isEncryptedBody, messageMode, newNonce, openBody, routeMode, sealBody,
  signRequest, verifyRequest, type ProtectionConfig,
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

test('routeMode defaults to sign, honours plain and encrypt, ignores query and rejects traversal', () => {
  const config: ProtectionConfig = {
    v: 1, serverKey: server.publicKey, default: 'sign', ws: [], events: [],
    http: [{ method: 'Post', path: '/items/:id', mode: 'encrypt' }, { method: 'GET', path: '/open', mode: 'plain' }],
  };
  assert.equal(routeMode(config, 'post', '/items/a?q=%2f'), 'encrypt');
  assert.equal(routeMode(config, 'get', '/open?x=1'), 'plain');
  assert.equal(routeMode(config, 'GET', '/items/a'), 'sign');
  assert.equal(routeMode(config, 'POST', '/other'), 'sign');
  for (const id of ['', '..', '.%2E', '%2e%2e', 'a%2fb', '%2F', '%5c']) {
    assert.equal(routeMode(config, 'POST', '/items/' + id), 'sign');
  }
});

test('messageMode returns listed mode or sign', () => {
  const list = [{ type: 'ping', mode: 'plain' as const }, { type: 'secret', mode: 'encrypt' as const }];
  assert.equal(messageMode(list, 'ping'), 'plain');
  assert.equal(messageMode(list, 'secret'), 'encrypt');
  assert.equal(messageMode(list, 'other'), 'sign');
  assert.equal(messageMode([], 'x'), 'sign');
});

const signed = { method: 'post', path: '/items/a?q=1', deviceId: 7, time: 1000, nonce: newNonce(), body: '{"a":1}' };
const sig = signRequest(key, signed);

test('sign round trip; string and bytes body give the same signature; empty body works', () => {
  assert.equal(signed.nonce.length, 22);
  assert.notEqual(newNonce(), newNonce());
  assert.ok(verifyRequest(serverKey, signed, sig));
  assert.ok(verifyRequest(serverKey, { ...signed, method: 'POST' }, sig));
  assert.equal(signRequest(key, { ...signed, body: new TextEncoder().encode('{"a":1}') }), sig);
  const { body: _b, ...noBody } = signed;
  assert.equal(signRequest(key, noBody), signRequest(key, { ...noBody, body: '' }));
  assert.ok(verifyRequest(serverKey, noBody, signRequest(key, noBody)));
});

test('sign fails on any changed part or tampered signature', () => {
  for (const change of [
    { method: 'PUT' }, { path: '/items/b?q=1' }, { path: '/items/a?q=2' }, { deviceId: 8 }, { time: 1001 },
    { nonce: newNonce() }, { body: '{"a":2}' }, { body: undefined },
  ]) {
    assert.equal(verifyRequest(serverKey, { ...signed, ...change }, sig), false);
  }
  const bad = (sig[0] === 'A' ? 'B' : 'A') + sig.slice(1);
  assert.equal(verifyRequest(serverKey, signed, bad), false);
  assert.equal(verifyRequest(serverKey, signed, ''), false);
  assert.equal(verifyRequest(serverKey, signed, '!!!'), false);
  assert.equal(verifyRequest(serverKey, signed, sig + 'AA'), false);
  assert.equal(verifyRequest(deviceBodyKeyFromServer(server.privateKey, device.publicKey, 8), signed, sig), false);
});

test('sign rejects invalid input', () => {
  for (const change of [{ deviceId: 0 }, { deviceId: 1.5 }, { time: 0.5 }, { time: 2 ** 53 }, { nonce: 'short' }, { nonce: '+'.repeat(22) }]) {
    assert.throws(() => signRequest(key, { ...signed, ...change }));
    assert.equal(verifyRequest(serverKey, { ...signed, ...change }, sig), false);
  }
});
