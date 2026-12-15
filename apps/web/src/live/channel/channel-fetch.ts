import type { AppResponse } from '@macontrol/contracts';
import {
  CHANNEL_ERROR_CODES,
  CHANNEL_HEADER,
  CHANNEL_HELLO_PATH,
  CHANNEL_PATH,
  SESSION_HEADER,
  clientChannelKeys,
  generateKeyPair,
  matchRoutePattern,
  pickInnerHeaders,
  PLAIN_READ_HEADERS,
  signPlainRead,
  openResponse,
  sealRequest,
  signHello,
  type ChannelHelloBody,
  type ChannelHelloReply,
  type ChannelKeys,
} from '@macontrol/channel';
import { channelKeys } from './channel-keys';

interface OpenChannel {
  id: string;
  keys: ChannelKeys;
  counter: number;
  plainReads: string[];
  serverKey: string;
}

/** Статуси, з якими `Response` не може мати тіла. */
const NULL_BODY_STATUS = new Set([101, 103, 204, 205, 304]);

let ready: OpenChannel | null = null;
let lastReadTime = 0;
let current: Promise<OpenChannel> | null = null;

/** Помилка відкритою відповіддю (до каналу або замість нього): як звичайна відповідь API, її розбирає `parse`. */
function plainResponse(status: number, code: string, message: string): Response {
  const body: AppResponse<never> = { ok: false, error: { code, message } };
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

class ChannelFailure extends Error {
  constructor(readonly response: Response) {
    super('channel');
  }
}

/**
 * `hello`: одноразовий X25519 браузера; сполучений пристрій ще й підписує його своїм ключем. Ключ сервера з відповіді
 * має збігтися з тим, що прийшов у QR (або з першого входу): інакше відповідає не наш Mac, і далі нічого не шлемо.
 */
async function hello(): Promise<OpenChannel> {
  const ephemeral = generateKeyPair();
  const serverKey = channelKeys.serverKey();
  const device = channelKeys.device();
  const body: ChannelHelloBody = { e: ephemeral.publicKey };
  if (device && serverKey) {
    body.d = device.deviceId;
    body.sig = signHello(device.privateKey, ephemeral.publicKey, serverKey);
  }
  const res = await fetch(CHANNEL_HELLO_PATH, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  const parsed = (await res.json().catch(() => null)) as AppResponse<ChannelHelloReply> | null;
  if (!parsed?.ok || !parsed.data) {
    // Пристрій відкликали або ключ не той: сесія і ключ більше нічого не дають, потрібне нове сполучення.
    if (parsed?.error?.code === CHANNEL_ERROR_CODES.deviceUnknown) {
      channelKeys.forgetDevice();
      channelKeys.setSession(null);
    }
    throw new ChannelFailure(new Response(JSON.stringify(parsed ?? {}), { status: res.status || 503, headers: { 'content-type': 'application/json' } }));
  }
  const reply = parsed.data;
  if (serverKey && reply.s !== serverKey) {
    throw new ChannelFailure(plainResponse(495, 'CHANNEL_SERVER_KEY', 'Ключ сервера не збігається з тим, що був у QR: це не твій Mac.'));
  }
  if (!serverKey) channelKeys.setServerKey(reply.s);
  const plainReads = Array.isArray(reply.plainReads) ? reply.plainReads.filter((path) => typeof path === 'string') : [];
  return { id: reply.id, keys: clientChannelKeys(ephemeral.privateKey, reply), counter: 0, plainReads, serverKey: reply.s };
}

function channel(): Promise<OpenChannel> {
  if (!current) {
    const pending = hello();
    current = pending;
    pending.then(
      (open) => {
        if (current === pending) ready = open;
      },
      () => {
        if (current === pending) resetChannel();
      },
    );
  }
  return current;
}

/** Закрити канал: наступний запит відкриє новий (після сполучення — уже підписаний). */
export function resetChannel(): void {
  current = null;
  ready = null;
}

function innerHeaders(init: RequestInit): Record<string, string> {
  const h: Record<string, string> = {};
  new Headers(init.headers).forEach((value, name) => {
    if (name !== 'content-type' && name !== 'authorization' && name !== 'cookie') h[name] = value;
  });
  const session = channelKeys.session();
  if (session) h[SESSION_HEADER] = session;
  return h;
}

function innerBody(body: RequestInit['body']): unknown {
  if (body === undefined || body === null) return undefined;
  if (typeof body !== 'string') throw new TypeError('Channel body must be a JSON string');
  return body ? JSON.parse(body) : undefined;
}

/** Рядки відповіді: кадр на рядок. */
async function* lines(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline = buffer.indexOf('\n');
      while (newline >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (line) yield line;
        newline = buffer.indexOf('\n');
      }
    }
    if (buffer.trim()) yield buffer.trim();
  } finally {
    reader.releaseLock();
  }
}

/** Розшифровує потік кадрів у звичайний `Response`: голова → статус і заголовки, далі тіло (і потокове теж). */
async function openStream(outer: Response, open: OpenChannel, counter: number): Promise<Response> {
  const frames = lines(outer.body as ReadableStream<Uint8Array>);
  let index = 0;
  const first = await frames.next();
  if (first.done) throw new TypeError('Empty channel response');
  const head = openResponse(open.keys.s2c, open.id, counter, index++, first.value);
  if (head.type !== 'head') throw new TypeError('Channel response without head');
  const headers = new Headers();
  for (const [name, value] of Object.entries(head.head.h ?? {})) {
    if (name === SESSION_HEADER) channelKeys.setSession(value);
    else headers.set(name, value);
  }
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await frames.next();
        if (next.done) return controller.close();
        const frame = openResponse(open.keys.s2c, open.id, counter, index++, next.value);
        if (frame.type === 'data') controller.enqueue(frame.data);
        else if (frame.type === 'end') controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
    cancel: () => void frames.return(undefined),
  });
  if (NULL_BODY_STATUS.has(head.head.s)) {
    void stream.cancel();
    return new Response(null, { status: head.head.s, headers });
  }
  return new Response(stream, { status: head.head.s, headers });
}

async function send(path: string, init: RequestInit): Promise<Response> {
  const open = await channel();
  const counter = ++open.counter;
  const frame = sealRequest(open.keys.c2s, open.id, counter, { m: (init.method ?? 'GET').toUpperCase(), p: path, h: innerHeaders(init), b: innerBody(init.body) });
  const outer = await fetch(CHANNEL_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain', [CHANNEL_HEADER]: open.id },
    body: frame,
    cache: 'no-store',
    signal: init.signal,
  });
  if (outer.status !== 200) return outer;
  return openStream(outer, open, counter);
}

/**
 * На LAN дозволені читання йдуть відкрито. На loopback без каналу діє лише Bearer агента.
 * Решта запитів іде кадрами. Канал протух на сервері (рестарт, 30 хв тиші) — новий `hello` і
 * повтор, один раз.
 */
export async function channelFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const loopback = typeof location !== 'undefined' && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  if (!loopback && ready && (init.method ?? 'GET').toUpperCase() === 'GET' && ready.plainReads.some((pattern) => matchRoutePattern(pattern, path))) {
    const device = channelKeys.device();
    if (device && ready.serverKey === channelKeys.serverKey()) {
      // Ed25519 детермінований. Два однакові GET за одну мілісекунду мають різні підписи.
      const time = Math.max(Date.now(), lastReadTime + 1);
      lastReadTime = time;
      const url = new URL(path, location.origin);
      const input = { method: 'GET', path: url.pathname + url.search, time, serverKey: ready.serverKey };
      const { headers } = pickInnerHeaders(Object.fromEntries(new Headers(init.headers)));
      headers[PLAIN_READ_HEADERS.device] = String(device.deviceId);
      headers[PLAIN_READ_HEADERS.time] = String(time);
      headers[PLAIN_READ_HEADERS.sig] = signPlainRead(device.privateKey, input);
      const res = await fetch(input.path, { ...init, headers, credentials: 'omit', cache: 'no-store', redirect: 'error' });
      if (res.status !== 403) return res;
      const code = ((await res.clone().json().catch(() => null)) as AppResponse<unknown> | null)?.error?.code;
      if (code !== CHANNEL_ERROR_CODES.required) return res;
    }
  }
  try {
    const res = await send(path, init);
    if (res.status !== 401) return res;
    const code = ((await res.clone().json().catch(() => null)) as AppResponse<unknown> | null)?.error?.code;
    if (code !== CHANNEL_ERROR_CODES.unknown) return res;
    resetChannel();
    return await send(path, init);
  } catch (error) {
    if (error instanceof ChannelFailure) return error.response;
    throw error;
  }
}
