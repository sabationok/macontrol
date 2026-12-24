export type StoreProviderName = 'upstash' | 'redis';

/** Провайдер сховища вебу, який обирає збірка: `STORE_PROVIDER`, інакше Vercel → upstash, решта → redis. */
export function pickStoreProvider(env: Record<string, string | undefined>): StoreProviderName {
  const set = env.STORE_PROVIDER;
  if (set === undefined || set === '') return env.VERCEL ? 'upstash' : 'redis';
  if (set === 'upstash' || set === 'redis') return set;
  throw new Error(`Невідомий STORE_PROVIDER «${set}»: очікується upstash або redis`);
}

/** Файл драйвера для провайдера, відносно кореня apps/web. */
export const STORE_DRIVER_FILE: Record<StoreProviderName, string> = {
  upstash: 'src/server/store/store-redis.vercel.ts',
  redis: 'src/server/store/store-redis-tcp.vercel.ts',
};
