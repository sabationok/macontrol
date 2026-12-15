import type { Request, Response } from 'express';

export interface LiveStreamLogger {
  warn(message: string): void;
}

export interface LiveStreamOptions {
  contentType: string;
  maxBufferedBytes: number;
  maxStallMs: number;
  logger: LiveStreamLogger;
  /** Для журналу: шлях потоку. */
  path?: string;
  /** Годинник; у тестах підміняється. */
  now?: () => number;
}

export interface LiveStream {
  /** `false` — потік закритий (раніше або саме зараз) чи сокет у backpressure. */
  write(line: string): boolean;
  /** Викликається один раз: `close` відповіді або наше закриття. */
  onClose(fn: () => void): void;
}

/**
 * Довгий потік рядків клієнту (NDJSON). Клієнт, що перестав читати, не накопичує пам'ять сервера: коли буфер запису
 * перевищив `maxBufferedBytes` або сокет стоїть у backpressure довше `maxStallMs`, потік закривається (`res.destroy()`).
 */
export function openLiveStream(req: Request, res: Response, opts: LiveStreamOptions): LiveStream {
  const now = opts.now ?? Date.now;
  const path = opts.path ?? req.originalUrl ?? req.url;
  const closeHandlers: Array<() => void> = [];
  let closed = false;
  let stalledSince: number | null = null;

  const finish = () => {
    if (closed) return;
    closed = true;
    closeHandlers.splice(0).forEach((fn) => fn());
  };

  res.status(200);
  res.setHeader('Content-Type', opts.contentType);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
  res.on('drain', () => {
    stalledSince = null;
  });
  // Відповідь, а не запит: у шифрованому каналі тіло запиту вже прочитане, і `close` запиту приходить одразу.
  res.on('close', finish);

  const abort = (buffered: number, stallMs: number) => {
    opts.logger.warn(`live stream ${path} closed: buffered ${buffered} B, stalled ${stallMs} ms`);
    res.destroy();
    finish();
  };

  return {
    write(line) {
      if (closed) return false;
      const stallMs = stalledSince === null ? 0 : now() - stalledSince;
      if (res.writableLength > opts.maxBufferedBytes || stallMs > opts.maxStallMs) {
        abort(res.writableLength, stallMs);
        return false;
      }
      const ok = res.write(line);
      if (!ok && stalledSince === null) stalledSince = now();
      return ok;
    },
    onClose(fn) {
      if (closed) fn();
      else closeHandlers.push(fn);
    },
  };
}
