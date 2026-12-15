import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { randomBytes } from '@noble/hashes/utils.js';
import { decodeBase64Url, encodeBase64Url, utf8, type Bytes } from './bytes.js';
import { generateKeyPair } from './server-key.js';

/** Версія формату зашифрованого значення сховища. */
export const STORE_SEAL_PREFIX = 'mcs1';

/** Ідентифікатор вебу й пара ключів X25519 у base64url (по 32 байти). */
export interface WebKeyPair {
  webId: string;
  publicKey: string;
  privateKey: string;
}

/** Створює окрему пару ключів для кожного середовища вебу. */
export function generateWebKeys(): WebKeyPair {
  const { publicKey, privateKey } = generateKeyPair();
  return { webId: 'mcw_' + encodeBase64Url(randomBytes(12)), publicKey, privateKey: encodeBase64Url(privateKey) };
}

/** Сервер і веб виводять спільний ключ сховища зі свого приватного й публічного ключа іншої сторони. */
export function webStoreKey(ownPrivateKey: Uint8Array, peerPublicKey: string, webId: string): Bytes {
  const peer = decodeBase64Url(peerPublicKey);
  if (peer.length !== 32) throw new RangeError('Invalid X25519 public key length');
  const secret = x25519.getSharedSecret(ownPrivateKey, peer);
  return hkdf(sha256, secret, utf8(webId), utf8('macontrol-web-store:v1'), 32) as Bytes;
}

/** Шифрує значення з випадковим nonce й прив’язує його до імені ключа сховища. */
export function sealStoreValue(key: Uint8Array, storeKey: string, plain: string): string {
  const nonce = randomBytes(24);
  const ciphertext = xchacha20poly1305(key, nonce, utf8(storeKey)).encrypt(utf8(plain));
  return [STORE_SEAL_PREFIX, encodeBase64Url(nonce), encodeBase64Url(ciphertext)].join('.');
}

/** Спільна помилка формату й перевірки автентичності значення. */
export class StoreSealError extends Error {
  name = 'StoreSealError';
}

/** Перевіряє лише префікс, без розшифрування. */
export const isSealedStoreValue = (value: unknown): value is string =>
  typeof value === 'string' && value.startsWith(STORE_SEAL_PREFIX + '.');

const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/** Повертає текст лише після перевірки формату, імені ключа й цілісності значення. */
export function openStoreValue(key: Uint8Array, storeKey: string, sealed: string): string {
  try {
    const parts = sealed.split('.');
    if (parts.length !== 3 || parts[0] !== STORE_SEAL_PREFIX) throw new StoreSealError();
    const nonce = decodeBase64Url(parts[1]);
    if (nonce.length !== 24) throw new StoreSealError();
    const cipher = xchacha20poly1305(key, nonce, utf8(storeKey));
    return decoder.decode(cipher.decrypt(decodeBase64Url(parts[2])));
  } catch {
    throw new StoreSealError('Invalid sealed store value');
  }
}
