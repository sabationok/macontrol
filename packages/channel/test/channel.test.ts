import { strict as assert } from 'node:assert';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { createChallenge, createCredential, verifyProof } from 'auth-by-sign';
import {
  decodeBase64Url,
  deriveSeed,
  derivePasswordRoot,
  encodeBase64Url,
  publicKeyOfSeed,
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
