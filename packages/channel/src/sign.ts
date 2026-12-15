import { ed25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { decodeBase64Url, encodeBase64Url, utf8, type Bytes } from './bytes.js';

/**
 * `auth-by-sign` v1 на чистому JS: на LAN по http у браузера немає `crypto.subtle`. Ті самі кроки, що в бібліотеці
 * (PBKDF2-SHA256 → HKDF → Ed25519), тест звіряє з її векторами. Сервер перевіряє самою бібліотекою.
 */

export const KDF_MIN_ITERATIONS = 600_000;
export const KDF_MAX_ITERATIONS = 2_000_000;
const KDF_MIN_SALT_BYTES = 16;
const SEED_LABEL = 'auth-by-sign:ed25519:v1';

/** Як `SignChallenge` бібліотеки. */
export interface SignChallenge {
  id: string;
  nonce: string;
  server: string;
  purpose: string;
  subject: string;
  expiresAt: number;
  kdf: { alg: 'PBKDF2-SHA256'; iterations: number; salt: string };
}

export interface SignOptions {
  expectServer?: string;
  expectPurpose?: string;
  expectSubject?: string;
  now?: number;
}

export async function derivePasswordRoot(password: string, salt: Uint8Array, iterations: number): Promise<Bytes> {
  if (!password) throw new RangeError('Empty password');
  if (!Number.isInteger(iterations) || iterations < KDF_MIN_ITERATIONS || iterations > KDF_MAX_ITERATIONS || salt.length < KDF_MIN_SALT_BYTES) {
    throw new RangeError('Invalid KDF parameters');
  }
  return (await pbkdf2Async(sha256, utf8(password), salt, { c: iterations, dkLen: 32 })) as Bytes;
}

/** root → насіння Ed25519; публічний ключ — для перевірки з векторами. */
export function deriveSeed(root: Uint8Array): Bytes {
  if (root.length !== 32) throw new RangeError('Invalid root');
  return hkdf(sha256, root, new Uint8Array(32), utf8(SEED_LABEL), 32) as Bytes;
}

export function publicKeyOfSeed(seed: Uint8Array): string {
  return encodeBase64Url(ed25519.getPublicKey(seed));
}

function proofInput(c: SignChallenge): Bytes {
  return utf8(JSON.stringify(['auth-by-sign:v1', c.id, c.nonce, c.server, c.purpose, c.subject]));
}

/** Пароль лишається тут; повертає `v1.<id>.<підпис>`. */
export async function signChallenge(password: string, challenge: SignChallenge, options: SignOptions = {}): Promise<string> {
  if (challenge.kdf?.alg !== 'PBKDF2-SHA256') throw new TypeError('Unsupported KDF');
  if (options.expectServer !== undefined && challenge.server !== options.expectServer) throw new TypeError('Unexpected server');
  if (options.expectPurpose !== undefined && challenge.purpose !== options.expectPurpose) throw new TypeError('Unexpected purpose');
  if (options.expectSubject !== undefined && challenge.subject !== options.expectSubject) throw new TypeError('Unexpected subject');
  if (challenge.expiresAt <= (options.now ?? Date.now())) throw new RangeError('Challenge expired');
  const root = await derivePasswordRoot(password, decodeBase64Url(challenge.kdf.salt), challenge.kdf.iterations);
  const seed = deriveSeed(root);
  try {
    return `v1.${challenge.id}.${encodeBase64Url(ed25519.sign(proofInput(challenge), seed))}`;
  } finally {
    root.fill(0);
    seed.fill(0);
  }
}
