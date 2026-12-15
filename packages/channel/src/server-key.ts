import { x25519 } from '@noble/curves/ed25519.js';
import { encodeBase64Url, type Bytes } from './bytes.js';

export interface KeyPair {
  privateKey: Bytes;
  /** base64url, 32 байти. */
  publicKey: string;
}

export function generateKeyPair(): KeyPair {
  const privateKey = x25519.utils.randomSecretKey() as Bytes;
  return { privateKey, publicKey: encodeBase64Url(x25519.getPublicKey(privateKey)) };
}

export function publicKeyOf(privateKey: Uint8Array): string {
  return encodeBase64Url(x25519.getPublicKey(privateKey));
}
