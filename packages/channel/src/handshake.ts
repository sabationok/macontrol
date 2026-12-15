import { x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { concatBytes, decodeBase64Url, encodeBase64Url, utf8, type Bytes } from './bytes.js';

const INFO = 'macontrol-channel:v1';

export interface KeyPair {
  privateKey: Bytes;
  /** base64url, 32 байти. */
  publicKey: string;
}

/** `POST /api/channel/hello`. */
export interface ChannelHelloBody {
  /** Одноразовий X25519 клієнта. */
  e: string;
  /** Сполучений пристрій: його id і підпис `signHello` ключем пристрою. Без них канал анонімний (лише сполучення). */
  d?: number;
  sig?: string;
}

export interface ChannelHelloReply {
  id: string;
  /** Одноразовий X25519 сервера. */
  e: string;
  /** Постійний X25519 сервера; браузер його пам'ятає. */
  s: string;
  plainReads?: string[];
}

export interface ChannelKeys {
  /** Браузер → сервер. */
  c2s: Bytes;
  /** Сервер → браузер. */
  s2c: Bytes;
}

export function generateKeyPair(): KeyPair {
  const privateKey = x25519.utils.randomSecretKey() as Bytes;
  return { privateKey, publicKey: encodeBase64Url(x25519.getPublicKey(privateKey)) };
}

export function publicKeyOf(privateKey: Uint8Array): string {
  return encodeBase64Url(x25519.getPublicKey(privateKey));
}

function split(ikm: Uint8Array, id: string): ChannelKeys {
  const okm = hkdf(sha256, ikm, utf8(id), utf8(INFO), 64);
  return { c2s: okm.slice(0, 32) as Bytes, s2c: okm.slice(32) as Bytes };
}

/** Браузер: ECDH(Ec, Es) ‖ ECDH(Ec, S). Без приватного S ці ключі не отримати. */
export function clientChannelKeys(ephemeral: Uint8Array, reply: ChannelHelloReply): ChannelKeys {
  return split(
    concatBytes(x25519.getSharedSecret(ephemeral, decodeBase64Url(reply.e)), x25519.getSharedSecret(ephemeral, decodeBase64Url(reply.s))),
    reply.id,
  );
}

/** Сервер: ECDH(Es, Ec) ‖ ECDH(S, Ec). */
export function serverChannelKeys(ephemeral: Uint8Array, staticKey: Uint8Array, clientEphemeral: string, id: string): ChannelKeys {
  const peer = decodeBase64Url(clientEphemeral);
  if (peer.length !== 32) throw new RangeError('Invalid key');
  return split(concatBytes(x25519.getSharedSecret(ephemeral, peer), x25519.getSharedSecret(staticKey, peer)), id);
}
