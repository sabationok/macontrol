import { ed25519 } from '@noble/curves/ed25519.js';
import { decodeBase64Url, encodeBase64Url, utf8, type Bytes } from './bytes.js';

/**
 * Ключ пристрою (Ed25519): браузер створює його при сполученні й шле публічну частину разом з кодом із QR; сервер
 * зберігає її на рядку пристрою. Далі кожен `hello` пристрій підписує: підпис покриває його одноразовий ключ каналу і
 * ключ сервера, тож канал належить саме цьому пристрою, а кожен кадр у ньому — його команда.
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

function helloMessage(ephemeral: string, server: string): Bytes {
  return utf8(`macontrol-channel:v1|hello|${ephemeral}|${server}`);
}

/** Підпис `hello`: `ephemeral` — одноразовий X25519 браузера, `server` — постійний X25519 сервера. */
export function signHello(privateKey: string, ephemeral: string, server: string): string {
  return encodeBase64Url(ed25519.sign(helloMessage(ephemeral, server), decodeBase64Url(privateKey)));
}

/** Не кидає: криві дані — false. */
export function verifyHello(publicKey: string, ephemeral: string, server: string, signature: string): boolean {
  try {
    return ed25519.verify(decodeBase64Url(signature), helloMessage(ephemeral, server), decodeBase64Url(publicKey));
  } catch {
    return false;
  }
}

export function isDevicePublicKey(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    return decodeBase64Url(value).length === 32;
  } catch {
    return false;
  }
}
