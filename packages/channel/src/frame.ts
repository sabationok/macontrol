import { chacha20poly1305 } from '@noble/ciphers/chacha.js';
import { concatBytes, decodeBase64Url, encodeBase64Url, readUint, uintBytes, utf8, type Bytes } from './bytes.js';

/**
 * Кадр запиту: base64url(лічильник 8 байт ‖ ChaCha20-Poly1305). Кадри відповіді — рядки base64url(шифротекст), nonce
 * з лічильника запиту й номера кадру. Напрям у nonce, канал в AAD: кадр не переставити між каналами чи напрямами.
 */

/** Що лежить у кадрі запиту. */
export interface ChannelRequest {
  /** Метод. */
  m: string;
  /** Шлях із query, `/api/...`. */
  p: string;
  /** Потрібні заголовки, малими літерами. */
  h?: Record<string, string>;
  /** Тіло (JSON). */
  b?: unknown;
}

/** Перший кадр відповіді. */
export interface ChannelResponseHead {
  /** Справжній статус. */
  s: number;
  h?: Record<string, string>;
}

/** Тип кадру відповіді — перший байт відкритого тексту. */
export const RESPONSE_FRAME = { head: 1, data: 2, end: 3 } as const;
export type ResponseFrame =
  | { type: 'head'; head: ChannelResponseHead }
  | { type: 'data'; data: Bytes }
  | { type: 'end' };

const aad = (id: string) => utf8(`mc1|${id}`);

function nonce(direction: 0 | 1, counter: number, index: number): Bytes {
  return concatBytes(Uint8Array.of(direction), uintBytes(counter, 7), uintBytes(index, 4));
}

export function sealRequest(key: Uint8Array, id: string, counter: number, request: ChannelRequest): string {
  const sealed = chacha20poly1305(key, nonce(0, counter, 0), aad(id)).encrypt(utf8(JSON.stringify(request)));
  return encodeBase64Url(concatBytes(uintBytes(counter, 8), sealed));
}

/** Кидає, якщо кадр підроблено. Лічильник — для перевірки повтору. */
export function openRequest(key: Uint8Array, id: string, frame: string): { counter: number; request: ChannelRequest } {
  const bytes = decodeBase64Url(frame.trim());
  if (bytes.length < 8 + 16) throw new RangeError('Short frame');
  const counter = readUint(bytes.subarray(0, 8));
  const plain = chacha20poly1305(key, nonce(0, counter, 0), aad(id)).decrypt(bytes.subarray(8));
  const request = JSON.parse(new TextDecoder().decode(plain)) as ChannelRequest;
  if (typeof request?.m !== 'string' || typeof request.p !== 'string' || !request.p.startsWith('/api/')) throw new TypeError('Bad request frame');
  return { counter, request };
}

function encodeFrame(frame: ResponseFrame): Bytes {
  if (frame.type === 'head') return concatBytes(Uint8Array.of(RESPONSE_FRAME.head), utf8(JSON.stringify(frame.head)));
  if (frame.type === 'data') return concatBytes(Uint8Array.of(RESPONSE_FRAME.data), frame.data);
  return Uint8Array.of(RESPONSE_FRAME.end);
}

/** Рядок кадру відповіді (без `\n`). */
export function sealResponse(key: Uint8Array, id: string, counter: number, index: number, frame: ResponseFrame): string {
  return encodeBase64Url(chacha20poly1305(key, nonce(1, counter, index), aad(id)).encrypt(encodeFrame(frame)));
}

export function openResponse(key: Uint8Array, id: string, counter: number, index: number, line: string): ResponseFrame {
  const plain = chacha20poly1305(key, nonce(1, counter, index), aad(id)).decrypt(decodeBase64Url(line.trim()));
  const type = plain[0];
  if (type === RESPONSE_FRAME.head) return { type: 'head', head: JSON.parse(new TextDecoder().decode(plain.subarray(1))) as ChannelResponseHead };
  if (type === RESPONSE_FRAME.data) return { type: 'data', data: plain.slice(1) as Bytes };
  if (type === RESPONSE_FRAME.end) return { type: 'end' };
  throw new TypeError('Bad response frame');
}
