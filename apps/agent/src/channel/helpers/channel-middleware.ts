import type { NextFunction, Request, Response } from 'express';
import type { OutgoingHttpHeader, OutgoingHttpHeaders } from 'node:http';
import { WEB_SESSION_COOKIE, type AppResponse } from '@macontrol/contracts';
import { CHANNEL_ERROR_CODES, CHANNEL_HEADER, CHANNEL_HELLO_PATH, CHANNEL_PATH, SESSION_HEADER, sealResponse, type ResponseFrame } from '@macontrol/channel';
import { requestPath } from '../../auth/helpers/request-path';
import type { SecureChannelService } from '../services/secure-channel.service';
import type { ChannelContext } from '../types/channel.types';

/** Більший кадр запиту не читаємо: команди Web UI — кілька кілобайт. */
const MAX_FRAME_BYTES = 256 * 1024;
/** Заголовки відповіді, які їдуть у кадрі; решта (довжина, з'єднання) — справа зовнішньої відповіді. */
const INNER_RESPONSE_HEADERS = new Set(['content-type', 'etag', 'cache-control', 'last-modified', 'retry-after']);

export type ChannelRequest = Request & { channel?: ChannelContext };

/**
 * Middleware перед body-parser (`main.ts`). `POST /api/channel`: розшифровує кадр, підставляє справжні метод, шлях,
 * заголовки й тіло, далі запит іде звичайним шляхом Nest (guard, роут), а відповідь, і потокова теж, іде назад
 * кадрами. Зовні — завжди 200 і шифротекст. Будь-який інший `/api/*` з LAN — 403 `CHANNEL_REQUIRED`, крім `hello`;
 * статика (html, js) іде як є. Цей Mac і Tailscale каналу не потребують.
 */
export function channelMiddleware(channels: SecureChannelService, tailnetPort: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const path = req.path;
    if (path === CHANNEL_PATH && req.method === 'POST') {
      void openChannelRequest(channels, req as ChannelRequest, res, next);
      return;
    }
    if (path.startsWith('/api/') && path !== CHANNEL_HELLO_PATH && requestPath(req, tailnetPort).type === 'lan') {
      plainError(res, 403, CHANNEL_ERROR_CODES.required, 'Encrypted channel required');
      return;
    }
    next();
  };
}

async function openChannelRequest(channels: SecureChannelService, req: ChannelRequest, res: Response, next: NextFunction) {
  const id = req.headers[CHANNEL_HEADER];
  let raw: string;
  try {
    raw = await readBody(req);
  } catch {
    plainError(res, 413, CHANNEL_ERROR_CODES.badFrame, 'Frame too large');
    return;
  }
  if (typeof id !== 'string' || !id) {
    plainError(res, 400, CHANNEL_ERROR_CODES.badFrame, 'Channel id required');
    return;
  }
  let opened;
  try {
    opened = channels.openFrame(id, raw);
  } catch {
    plainError(res, 400, CHANNEL_ERROR_CODES.badFrame, 'Bad frame');
    return;
  }
  if (!opened) {
    plainError(res, 401, CHANNEL_ERROR_CODES.unknown, 'Channel expired');
    return;
  }
  const { channel, counter, request } = opened;
  const inner = Object.fromEntries(Object.entries(request.h ?? {}).map(([name, value]) => [name.toLowerCase(), String(value)]));
  const session = inner[SESSION_HEADER];
  delete inner[SESSION_HEADER];
  delete inner.cookie;
  delete inner.authorization;
  req.headers = {
    ...inner,
    host: req.headers.host,
    'user-agent': req.headers['user-agent'],
    ...(session ? { cookie: `${WEB_SESSION_COOKIE}=${encodeURIComponent(session)}` } : {}),
    ...(request.b !== undefined ? { 'content-type': 'application/json' } : {}),
  };
  req.method = request.m.toUpperCase();
  req.url = request.p;
  req.originalUrl = request.p;
  req.body = request.b;
  req.channel = { id: channel.id, deviceId: channel.deviceId };
  sealResponseStream(res, channel.keys.s2c, channel.id, counter);
  next();
}

/** Підміняє запис відповіді: перший запис дає кадр-голову (статус і потрібні заголовки), далі кадри даних, кінець. */
function sealResponseStream(res: Response, key: Uint8Array, id: string, counter: number) {
  const write = res.write.bind(res) as (chunk: string) => boolean;
  const end = res.end.bind(res) as (chunk?: string) => Response;
  const writeHead = res.writeHead.bind(res) as (status: number, headers?: OutgoingHttpHeaders) => Response;
  let index = 0;
  let headSent = false;
  const frame = (value: ResponseFrame) => `${sealResponse(key, id, counter, index++, value)}\n`;

  const sendHead = () => {
    if (headSent) return;
    headSent = true;
    const h: Record<string, string> = {};
    for (const [name, value] of Object.entries(res.getHeaders())) {
      if (INNER_RESPONSE_HEADERS.has(name) && value !== undefined) h[name] = String(value);
    }
    const session = sessionFromSetCookie(res.getHeader('set-cookie'));
    if (session !== undefined) h[SESSION_HEADER] = session;
    const status = res.statusCode;
    for (const name of res.getHeaderNames()) res.removeHeader(name);
    writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-accel-buffering': 'no' });
    write(frame({ type: 'head', head: { s: status, h } }));
  };
  /** Копія у власний ArrayBuffer: Buffer може лежати в спільному пулі, а шифр бере лише `Uint8Array<ArrayBuffer>`. */
  const toBytes = (chunk: unknown, encoding?: unknown): Uint8Array<ArrayBuffer> | null => {
    if (chunk === undefined || chunk === null || typeof chunk === 'function') return null;
    if (typeof chunk === 'string') return new Uint8Array(Buffer.from(chunk, typeof encoding === 'string' ? (encoding as BufferEncoding) : 'utf8'));
    return chunk instanceof Uint8Array ? new Uint8Array(chunk) : null;
  };

  res.writeHead = ((status: number, ...rest: unknown[]) => {
    res.statusCode = status;
    const headers = rest.find((item) => item && typeof item === 'object') as OutgoingHttpHeaders | OutgoingHttpHeader[] | undefined;
    if (headers && !Array.isArray(headers)) for (const [name, value] of Object.entries(headers)) if (value !== undefined) res.setHeader(name, value);
    return res;
  }) as Response['writeHead'];
  res.flushHeaders = () => sendHead();
  res.write = ((chunk: unknown, encoding?: unknown, callback?: unknown) => {
    sendHead();
    const bytes = toBytes(chunk, encoding);
    const done = typeof encoding === 'function' ? encoding : callback;
    const ok = bytes && bytes.length > 0 ? write(frame({ type: 'data', data: bytes })) : true;
    if (typeof done === 'function') process.nextTick(done as () => void);
    return ok;
  }) as Response['write'];
  res.end = ((chunk?: unknown, encoding?: unknown, callback?: unknown) => {
    sendHead();
    const bytes = toBytes(chunk, encoding);
    if (bytes && bytes.length > 0) write(frame({ type: 'data', data: bytes }));
    end(frame({ type: 'end' }));
    const done = [chunk, encoding, callback].find((item) => typeof item === 'function');
    if (done) process.nextTick(done as () => void);
    return res;
  }) as Response['end'];
}

/** `Set-Cookie: mc_session=…` → значення для кадру; '' — сесію закрито; undefined — відповідь сесію не чіпала. */
function sessionFromSetCookie(header: string | number | string[] | undefined): string | undefined {
  const lines = Array.isArray(header) ? header : typeof header === 'string' ? [header] : [];
  for (const line of lines) {
    const [pair, ...attributes] = line.split(';');
    const index = pair.indexOf('=');
    if (pair.slice(0, index).trim() !== WEB_SESSION_COOKIE) continue;
    const cleared = attributes.some((attribute) => /^\s*max-age=0\s*$/i.test(attribute) || /^\s*expires=thu, 01 jan 1970/i.test(attribute));
    return cleared ? '' : decodeURIComponent(pair.slice(index + 1).trim());
  }
  return undefined;
}

function readBody(req: Request): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_FRAME_BYTES) {
        reject(new RangeError('Too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function plainError(res: Response, status: number, code: string, message: string) {
  const body: AppResponse<never> = { ok: false, error: { code, message } };
  res.status(status).setHeader('cache-control', 'no-store');
  res.json(body);
}
