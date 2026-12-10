import { strict as assert } from 'node:assert';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { createChallenge, createCredential, verifyProof } from 'auth-by-sign';
import {
  clientChannelKeys,
  decodeBase64Url,
  deriveSeed,
  derivePasswordRoot,
  encodeBase64Url,
  generateKeyPair,
  openRequest,
  openResponse,
  pickInnerHeaders,
  publicKeyOfSeed,
  ReplayWindow,
  sealRequest,
  sealResponse,
  serverChannelKeys,
  signChallenge,
  type SignChallenge,
} from '../src/index.ts';

const vectors = createRequire(import.meta.url)('auth-by-sign/vectors.json') as {
  v1: Array<{ password: string; salt: string; iterations: number; root: string; publicKey: string; challenge: SignChallenge; proof: string }>;
};

test('підпис збігається з векторами auth-by-sign байт у байт', async () => {
  for (const vector of vectors.v1) {
    const root = await derivePasswordRoot(vector.password, decodeBase64Url(vector.salt), vector.iterations);
    assert.equal(encodeBase64Url(root), vector.root);
    assert.equal(publicKeyOfSeed(deriveSeed(root)), vector.publicKey);
    assert.equal(await signChallenge(vector.password, vector.challenge, { now: 0 }), vector.proof);
  }
});

test('підпис порту проходить verifyProof бібліотеки; чужий пароль — ні', async () => {
  const credential = await createCredential('correct horse battery staple');
  const input = { server: 'macontrol:test', purpose: 'signin', subject: 'owner' };
  const challenge = createChallenge({ ...input, kdf: credential });
  const proof = await signChallenge('correct horse battery staple', challenge, { expectServer: input.server });
  assert.equal(await verifyProof({ ...input, credential, challenge, proof }), true);
  const wrong = await signChallenge('wrong horse battery staple', challenge);
  assert.equal(await verifyProof({ ...input, credential, challenge, proof: wrong }), false);
  await assert.rejects(signChallenge('x', challenge, { expectServer: 'other' }));
});

test('рукостискання дає однакові ключі; без приватного S — інші', () => {
  const server = generateKeyPair();
  const serverEphemeral = generateKeyPair();
  const client = generateKeyPair();
  const id = 'channel-1';
  const serverKeys = serverChannelKeys(serverEphemeral.privateKey, server.privateKey, client.publicKey, id);
  const clientKeys = clientChannelKeys(client.privateKey, { id, e: serverEphemeral.publicKey, s: server.publicKey });
  assert.deepEqual(clientKeys, serverKeys);
  const forged = generateKeyPair();
  const mitm = clientChannelKeys(client.privateKey, { id, e: serverEphemeral.publicKey, s: forged.publicKey });
  assert.notDeepEqual(mitm.c2s, serverKeys.c2s);
});

test('заголовки кадру проходять за списком дозволених, токен сесії повертається окремо', () => {
  assert.deepEqual(pickInnerHeaders({
    'Tailscale-User-Login': 'user@example.com',
    'X-Forwarded-For': '192.0.2.1',
    Host: 'example.com',
    Cookie: 'mc_session=other',
    Authorization: 'Bearer other',
    'If-None-Match': '"etag"',
    'x-mc-session': 'session-token',
  }), {
    headers: { 'if-none-match': '"etag"' },
    session: 'session-token',
  });
});

test('кадри: запит і відповідь туди й назад; підміна, чужий канал і чужий номер не проходять', () => {
  const key = new Uint8Array(32).fill(7);
  const frame = sealRequest(key, 'a', 5, { m: 'GET', p: '/api/ui/shell', h: { authorization: 'Bearer secret' } });
  assert.ok(!frame.includes('secret'));
  const opened = openRequest(key, 'a', frame);
  assert.equal(opened.counter, 5);
  assert.equal(opened.request.h?.authorization, 'Bearer secret');
  assert.throws(() => openRequest(key, 'b', frame));
  const tampered = decodeBase64Url(frame);
  tampered[12] ^= 1;
  assert.throws(() => openRequest(key, 'a', encodeBase64Url(tampered)));

  const line = sealResponse(key, 'a', 5, 1, { type: 'data', data: new TextEncoder().encode('{"ok":true}') });
  const data = openResponse(key, 'a', 5, 1, line);
  assert.equal(data.type, 'data');
  if (data.type === 'data') assert.equal(new TextDecoder().decode(data.data), '{"ok":true}');
  assert.throws(() => openResponse(key, 'a', 6, 1, line));
  assert.throws(() => openResponse(key, 'a', 5, 2, line));
  assert.deepEqual(openResponse(key, 'a', 5, 0, sealResponse(key, 'a', 5, 0, { type: 'head', head: { s: 304 } })), { type: 'head', head: { s: 304 } });
});

test('вікно повтору: кожен лічильник раз, старі — ні', () => {
  const window = new ReplayWindow(4);
  assert.equal(window.accept(1), true);
  assert.equal(window.accept(3), true);
  assert.equal(window.accept(2), true);
  assert.equal(window.accept(3), false);
  assert.equal(window.accept(0), false);
  assert.equal(window.accept(10), true);
  assert.equal(window.accept(6), false);
  assert.equal(window.accept(7), true);
});

test('ключ пристрою: підпис hello проходить лише для того самого ключа каналу й сервера', async () => {
  const { generateDeviceKey, signHello, verifyHello, isDevicePublicKey } = await import('../src/index.ts');
  const device = generateDeviceKey();
  assert.ok(isDevicePublicKey(device.publicKey));
  const sig = signHello(device.privateKey, 'eph', 'srv');
  assert.equal(verifyHello(device.publicKey, 'eph', 'srv', sig), true);
  assert.equal(verifyHello(device.publicKey, 'eph2', 'srv', sig), false);
  assert.equal(verifyHello(device.publicKey, 'eph', 'srv2', sig), false);
  assert.equal(verifyHello(generateDeviceKey().publicKey, 'eph', 'srv', sig), false);
  assert.equal(verifyHello(device.publicKey, 'eph', 'srv', 'garbage'), false);
});
