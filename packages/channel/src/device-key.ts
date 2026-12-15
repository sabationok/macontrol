import { ed25519 } from '@noble/curves/ed25519.js';
import { decodeBase64Url, encodeBase64Url } from './bytes.js';

/**
 * Ключ пристрою (Ed25519): браузер створює його при сполученні й шле публічну частину разом з кодом із QR; сервер
 * зберігає її на рядку пристрою. З нього і ключа сервера виходить ключ запитів пристрою (`protection.ts`).
 */
export interface DeviceKey {
  /** base64url, 32 байти; лежить лише в браузері. */
  privateKey: string;
  /** base64url, 32 байти. */
  publicKey: string;
}

export function generateDeviceKey(): DeviceKey {
  const secret = ed25519.utils.randomSecretKey();
  return { privateKey: encodeBase64Url(secret), publicKey: encodeBase64Url(ed25519.getPublicKey(secret)) };
}

export function isDevicePublicKey(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    return decodeBase64Url(value).length === 32;
  } catch {
    return false;
  }
}
