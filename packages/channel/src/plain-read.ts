import { ed25519 } from '@noble/curves/ed25519.js';
import { decodeBase64Url, encodeBase64Url, utf8, type Bytes } from './bytes.js';

export const PLAIN_READ_HEADERS = { device: 'x-mc-device', time: 'x-mc-time', sig: 'x-mc-sig' } as const;
export const PLAIN_READ_WINDOW_MS = 60_000;

export interface PlainReadInput {
  method: string;
  path: string;
  time: number;
  serverKey: string;
}

export function plainReadMessage({ method, path, time, serverKey }: PlainReadInput): Bytes {
  return utf8(`mc-plain-read:v1\n${method}\n${path}\n${time}\n${serverKey}`);
}

export function signPlainRead(privateKey: string, input: PlainReadInput): string {
  return encodeBase64Url(ed25519.sign(plainReadMessage(input), decodeBase64Url(privateKey)));
}

export function verifyPlainRead(publicKey: string, input: PlainReadInput, sig: string): boolean {
  try {
    return ed25519.verify(decodeBase64Url(sig), plainReadMessage(input), decodeBase64Url(publicKey));
  } catch {
    return false;
  }
}

export { matchRoutePattern } from './encrypted-body.js';
