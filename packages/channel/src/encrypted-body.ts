import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { ed25519, x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { randomBytes } from '@noble/hashes/utils.js';
import { decodeBase64Url, encodeBase64Url, utf8, type Bytes } from './bytes.js';

export const ENCRYPTION_CONFIG_PATH = '/api/encryption';
export const ENCRYPTED_BODY_WINDOW_MS = 60_000;
export const ENCRYPTION_ERROR_CODES = { required: 'ENCRYPTION_REQUIRED', invalid: 'ENCRYPTION_INVALID' } as const;

export interface EncryptedRoute {
  method: string;
  path: string;
}

export interface EncryptionConfig {
  v: 1;
  serverKey: string;
  http: EncryptedRoute[];
  ws: string[];
  events: string[];
}

export interface EncryptedBody {
  v: 1;
  d: number;
  t: number;
  n: string;
  c: string;
}

export class EncryptedBodyError extends Error {
  name = 'EncryptedBodyError';
}

function deviceBodyKey(privateKey: Uint8Array, publicKey: Uint8Array, deviceId: number): Bytes {
  const secret = x25519.getSharedSecret(privateKey, publicKey);
  if (secret.every((byte) => byte === 0)) throw new Error('Invalid X25519 shared secret');
  return hkdf(sha256, secret, new Uint8Array(), utf8(`macontrol-encrypt:v1|${deviceId}`), 32) as Bytes;
}

export function deviceBodyKeyFromDevice(devicePrivateKeyEd25519: string, serverKey: string, deviceId: number): Bytes {
  const secret = ed25519.utils.toMontgomerySecret(decodeBase64Url(devicePrivateKeyEd25519));
  return deviceBodyKey(secret, decodeBase64Url(serverKey), deviceId);
}

export function deviceBodyKeyFromServer(serverPrivateKey: Uint8Array, devicePublicKeyEd25519: string, deviceId: number): Bytes {
  const peer = ed25519.utils.toMontgomery(decodeBase64Url(devicePublicKeyEd25519));
  return deviceBodyKey(serverPrivateKey, peer, deviceId);
}

const MAX_CIPHERTEXT_CHARS = 1024 * 1024;
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

export function isEncryptedBody(value: unknown): value is EncryptedBody {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { v, d, t, n, c } = value as Partial<EncryptedBody>;
  return v === 1 && typeof d === 'number' && Number.isSafeInteger(d) && d > 0 && Number.isSafeInteger(t)
    && typeof n === 'string' && /^[A-Za-z0-9_-]{32}$/.test(n)
    && typeof c === 'string' && c.length >= 22 && c.length <= MAX_CIPHERTEXT_CHARS
    && c.length % 4 !== 1 && /^[A-Za-z0-9_-]+$/.test(c)
    && Object.keys(value).length === 5;
}

function aad({ method, path }: EncryptedRoute, d: number, t: number): Bytes {
  return utf8(`mce1|${method.toUpperCase()}|${path}|${d}|${t}`);
}

export function sealBody(
  key: Uint8Array,
  input: EncryptedRoute & { deviceId: number; time: number; plain: string },
): EncryptedBody {
  const { deviceId: d, time: t, plain } = input;
  const bytes = utf8(plain);
  if (!Number.isSafeInteger(d) || d <= 0 || !Number.isSafeInteger(t) || bytes.length + 16 > MAX_CIPHERTEXT_CHARS * 3 / 4) {
    throw new EncryptedBodyError('Invalid body input');
  }
  const nonce = randomBytes(24);
  const ciphertext = xchacha20poly1305(key, nonce, aad(input, d, t)).encrypt(bytes);
  return { v: 1, d, t, n: encodeBase64Url(nonce), c: encodeBase64Url(ciphertext) };
}

/** Час і повторне використання nonce перевіряє сервер. */
export function openBody(key: Uint8Array, route: EncryptedRoute, body: EncryptedBody): string {
  if (!isEncryptedBody(body)) throw new EncryptedBodyError('Invalid encrypted body');
  try {
    const cipher = xchacha20poly1305(key, decodeBase64Url(body.n), aad(route, body.d, body.t));
    return decoder.decode(cipher.decrypt(decodeBase64Url(body.c)));
  } catch {
    throw new EncryptedBodyError('Invalid encrypted body');
  }
}

export function findEncryptedRoute(config: EncryptionConfig, method: string, path: string): EncryptedRoute | undefined {
  const upper = method.toUpperCase();
  return config.http.find((route) => route.method.toUpperCase() === upper && matchRoutePattern(route.path, path));
}

/** Порівнюємо до нормалізації URL браузером. Query входить лише до AAD. */
export function matchRoutePattern(pattern: string, path: string): boolean {
  const [pathname] = path.split('?', 1);
  if (!pathname.startsWith('/') || pathname.includes('//') || /[\\#]|%2f|%5c/i.test(pathname)) return false;
  const segments = pathname.split('/');
  const parts = pattern.split('/');
  return segments.length === parts.length && segments.every((segment, i) => {
    if (/^(?:\.|%2e){1,2}$/i.test(segment)) return false;
    return /^:[^:]+$/.test(parts[i]) ? segment.length > 0 : segment === parts[i];
  });
}
