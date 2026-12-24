import 'server-only';
import Redis from 'ioredis';
import { StoreUnavailableError, type StoreDriver, type StoreRedis } from './store-client';

type Command = (string | number)[];
let connection: Promise<Redis> | undefined;

async function connect(url: string): Promise<Redis> {
  const client = new Redis(url, {
    keyPrefix: process.env.REDIS_PREFIX ?? '',
    lazyConnect: true,
    retryStrategy: () => null,
    maxRetriesPerRequest: 0,
    enableOfflineQueue: false,
  });
  client.on('error', () => { /* Помилку отримує викликач connect або команди. */ });
  await client.connect();
  client.once('end', () => { connection = undefined; });
  return client;
}

async function redis(): Promise<Redis> {
  const url = process.env.REDIS_URL;
  if (!url) throw new StoreUnavailableError('Redis не налаштовано');
  try {
    return await (connection ??= connect(url));
  } catch {
    connection = undefined;
    throw new StoreUnavailableError('Redis недоступний');
  }
}

// keyPrefix не діє на MATCH. Шаблон із префіксом має шукати саме його, навіть якщо він містить символи glob.
function prepare([name, ...args]: Command, prefix: string): [string, ...Command] {
  // Виклик HGETALL у верхньому регістрі зберігає плоский масив пар без перетворення ioredis на об’єкт.
  const op = String(name).toUpperCase();
  // ioredis applies keyPrefix to keys only, never to pub/sub channels.
  if (op === 'PUBLISH') args[0] = prefix + args[0];
  if (op === 'SCAN' && prefix) {
    const pattern = prefix.replace(/[\\*?\[\]]/g, '\\$&');
    const match = args.findIndex((arg, i) => i % 2 === 1 && String(arg).toUpperCase() === 'MATCH');
    if (match < 0) args.push('MATCH', pattern + '*');
    else args[match + 1] = pattern + args[match + 1];
  }
  return [op, ...args];
}

function unpack(op: string, value: unknown, prefix: string): unknown {
  if (op !== 'SCAN' || !prefix) return value;
  const [cursor, keys] = value as [string, string[]];
  return [cursor, keys.filter((key) => key.startsWith(prefix)).map((key) => key.slice(prefix.length))];
}

const tcpRedisStore: StoreRedis = {
  subscribe(channel, onMessage, onEnd) {
    let closed = false;
    let subscriber: Redis | undefined;
    const stop = () => {
      closed = true;
      subscriber?.disconnect();
    };
    const end = () => {
      if (closed) return;
      stop();
      onEnd?.();
    };
    void redis().then(async (client) => {
      if (closed) return;
      subscriber = client.duplicate({ lazyConnect: true, retryStrategy: () => null });
      subscriber.once('end', end);
      subscriber.on('error', end);
      subscriber.on('message', (_, message) => {
        if (!closed) onMessage(message);
      });
      await subscriber.connect();
      if (!closed) await subscriber.subscribe((client.options.keyPrefix ?? '') + channel);
    }).catch(end);
    return stop;
  },
  async command<T>(command: Command) {
    const client = await redis();
    const prefix = client.options.keyPrefix ?? '';
    const args = prepare(command, prefix);
    return unpack(args[0], await client.call(...args), prefix) as T;
  },
  async pipeline(commands, atomic = false) {
    if (!commands.length) return [];
    const client = await redis();
    const prefix = client.options.keyPrefix ?? '';
    const batch = atomic ? client.multi() : client.pipeline();
    const prepared = commands.map((command) => prepare(command, prefix));
    for (const args of prepared) batch.call(...args);
    try {
      const replies = await batch.exec();
      if (!replies) throw new StoreUnavailableError('Redis не виконав транзакцію');
      return replies.map(([error, value], i) => error
        ? { error: error.message }
        : { result: unpack(prepared[i][0], value, prefix) });
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('EXECABORT')) {
        return commands.map(() => ({ error: error.message }));
      }
      throw error;
    }
  },
};

export const storeDriver: StoreDriver = {
  provider: 'redis',
  isConfigured: () => Boolean(process.env.REDIS_URL),
  create: () => tcpRedisStore,
};
