import 'server-only';
import { storeDriver } from '@store-driver';
import type { StoreRedis } from './store-client';

// `@store-driver` — webpack-аліас на один файл драйвера, який обирає `next.config.ts` під час збірки
// (docs/state-shape-spec.md, 4б.12); типи — `store-driver.d.ts`.
let client: StoreRedis | undefined;

/** Клієнт сховища драйвера збірки; створюється один раз. */
export function getStoreClient(): StoreRedis {
  return (client ??= storeDriver.create());
}

/** Чи задано env драйвера (без з'єднання). */
export function isStoreConfigured(): boolean {
  return storeDriver.isConfigured();
}
