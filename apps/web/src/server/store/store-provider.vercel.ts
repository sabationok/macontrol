import 'server-only';
import { upstashStore, type StoreRedis } from './store-redis.vercel';
import { tcpRedisStore } from './store-redis-tcp.vercel';

const providers = { upstash: upstashStore, redis: tcpRedisStore } satisfies Record<string, StoreRedis>;
const provider = process.env.STORE_PROVIDER ?? 'upstash';
if (provider !== 'upstash' && provider !== 'redis') throw new Error('Невідомий STORE_PROVIDER');

export const webStore = providers[provider];
