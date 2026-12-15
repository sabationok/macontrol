import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { ed25519, x25519 } from '@noble/curves/ed25519.js';
import { hmac } from '@noble/hashes/hmac.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { randomBytes } from '@noble/hashes/utils.js';
import { decodeBase64Url, encodeBase64Url, utf8, type Bytes } from './bytes.js';

export const ENCRYPTION_CONFIG_PATH = '/api/encryption';
export const PROTECTION_WINDOW_MS = 60_000;
export const PROTECTION_ERROR_CODES = {
  signatureRequired: 'SIGNATURE_REQUIRED',
  encryptionRequired: 'ENCRYPTION_REQUIRED',
  invalid: 'PROTECTION_INVALID',
} as const;
export const SIGN_HEADERS = { device: 'x-mc-device', time: 'x-mc-time', nonce: 'x-mc-nonce', sig: 'x-mc-sig' } as const;

export type ProtectionMode = 'plain' | 'sign' | 'encrypt';

export interface EncryptedRoute {
  method: string;
  path: string;
}

export interface ProtectedRoute {
  method: string;
  path: string;
  mode: 'plain' | 'encrypt';
}

export interface ProtectedMessage {
  type: string;
  mode: 'plain' | 'encrypt';
}

/** Лише винятки; усе, чого немає в списках, має режим `default`. */
export interface ProtectionConfig {
  v: 1;
  serverKey: string;
  default: 'sign';
  http: ProtectedRoute[];
  ws: ProtectedMessage[];
  events: ProtectedMessage[];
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

export function routeMode(config: ProtectionConfig, method: string, path: string): ProtectionMode {
  const upper = method.toUpperCase();
  const found = config.http.find((route) => route.method.toUpperCase() === upper && matchRoutePattern(route.path, path));
  return found?.mode ?? config.default;
}

export function messageMode(list: ProtectedMessage[], type: string, fallback: ProtectionMode = 'sign'): ProtectionMode {
  return list.find((item) => item.type === type)?.mode ?? fallback;
}

export interface SignInput {
  method: string;
  path: string;
  deviceId: number;
  time: number;
  nonce: string;
  body?: Uint8Array | string;
}

const NONCE_RE = /^[A-Za-z0-9_-]{22}$/;

export function newNonce(): string {
  return encodeBase64Url(randomBytes(16));
}

function signedMessage({ method, path, deviceId, time, nonce, body }: SignInput): Bytes {
  if (!Number.isSafeInteger(deviceId) || deviceId <= 0 || !Number.isSafeInteger(time) || !NONCE_RE.test(nonce)) {
    throw new EncryptedBodyError('Invalid sign input');
  }
  const bytes = body === undefined ? new Uint8Array() : typeof body === 'string' ? utf8(body) : body;
  return utf8(`mcs1|${method.toUpperCase()}|${path}|${deviceId}|${time}|${nonce}|${encodeBase64Url(sha256(bytes))}`);
}

export function signRequest(key: Uint8Array, input: SignInput): string {
  return encodeBase64Url(hmac(sha256, key, signedMessage(input)));
}

/** Час і повторне використання nonce перевіряє сервер. Не кидає. */
export function verifyRequest(key: Uint8Array, input: SignInput, sig: string): boolean {
  try {
    const given = decodeBase64Url(sig);
    const expected = hmac(sha256, key, signedMessage(input));
    if (given.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < expected.length; i++) diff |= given[i] ^ expected[i];
    return diff === 0;
  } catch {
    return false;
  }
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
