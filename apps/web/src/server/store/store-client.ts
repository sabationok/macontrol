import 'server-only';
import type { StoreExecResult } from '@macontrol/contracts';
import { HttpException } from '../api/http-exception.ts';

/** Спільний інтерфейс клієнта сховища вебу для Upstash REST і Redis TCP. */
export interface StoreRedis {
  subscribe(channel: string, onMessage: (message: string) => void, onEnd?: () => void): () => void;
  command<T = unknown>(command: (string | number)[]): Promise<T>;
  /** Кожна команда зі своїм `result` / `error`; `atomic` — MULTI/EXEC. */
  pipeline(commands: (string | number)[][], atomic?: boolean): Promise<StoreExecResult[]>;
}

/** Драйвер сховища: його обирає збірка (`@store-driver`), у бандл потрапляє лише один. */
export interface StoreDriver {
  provider: 'upstash' | 'redis';
  /** Чи задано env драйвера; без з'єднання. */
  isConfigured(): boolean;
  create(): StoreRedis;
}

export class StoreUnavailableError extends HttpException<'STORE_UNAVAILABLE'> {
  constructor(message: string) {
    super(503, 'STORE_UNAVAILABLE', message);
  }
}
