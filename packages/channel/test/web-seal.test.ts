import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  decodeBase64Url,
  encodeBase64Url,
  generateKeyPair,
  generateWebKeys,
  isSealedStoreValue,
  openStoreValue,
  sealStoreValue,
  StoreSealError,
  webStoreKey,
} from '../src/index.ts';

const server = generateKeyPair();
const web = generateWebKeys();
const key = webStoreKey(server.privateKey, web.publicKey, web.webId);
const webKey = webStoreKey(decodeBase64Url(web.privateKey), server.publicKey, web.webId);
const storeKey = 'ui:shell';
const plain = '{"title":"Головна"}';
const sealed = sealStoreValue(key, storeKey, plain);

test('веб отримує випадковий ідентифікатор і два 32-байтові ключі', () => {
  assert.match(web.webId, /^mcw_[A-Za-z0-9_-]{16}$/);
  assert.equal(decodeBase64Url(web.publicKey).length, 32);
  assert.equal(decodeBase64Url(web.privateKey).length, 32);
});

test('сервер і веб виводять однаковий ключ для одного webId', () => {
  assert.deepEqual(key, webKey);
  assert.equal(key.length, 32);
  assert.notDeepEqual(key, webStoreKey(server.privateKey, web.publicKey, generateWebKeys().webId));
  assert.throws(() => webStoreKey(server.privateKey, 'AA', web.webId), RangeError);
});

test('веб читає значення сервера, повторне шифрування дає інший результат', () => {
  assert.ok(isSealedStoreValue(sealed));
  assert.equal(openStoreValue(webKey, storeKey, sealed), plain);
  assert.notEqual(sealStoreValue(key, storeKey, plain), sealed);
});

test('інше ім’я ключа або приватний ключ іншого вебу не підходять', () => {
  const other = webStoreKey(decodeBase64Url(generateWebKeys().privateKey), server.publicKey, web.webId);
  assert.throws(() => openStoreValue(key, 'ui:state', sealed), StoreSealError);
  assert.throws(() => openStoreValue(other, storeKey, sealed), StoreSealError);
});

test('зміна одного біта шифротексту порушує цілісність', () => {
  const parts = sealed.split('.');
  const bytes = decodeBase64Url(parts[2]);
  bytes[0] ^= 1;
  parts[2] = encodeBase64Url(bytes);
  assert.throws(() => openStoreValue(key, storeKey, parts.join('.')), StoreSealError);
});

test('префікса замало, відкритий текст і хибний формат відхиляються', () => {
  assert.ok(isSealedStoreValue('mcs1.x'));
  assert.equal(isSealedStoreValue(plain), false);
  assert.equal(isSealedStoreValue(null), false);
  const [, nonce, ciphertext] = sealed.split('.');
  for (const value of ['mcs1.x', plain, sealed.replace('mcs1', 'mcs2'), sealed + '.', 'mcs1.AA.' + ciphertext, 'mcs1.' + nonce + '.!']) {
    assert.throws(() => openStoreValue(key, storeKey, value), StoreSealError);
  }
});
