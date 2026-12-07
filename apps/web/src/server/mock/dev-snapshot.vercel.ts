import 'server-only';
import { REDIS_KEY_PREFIX, STORE_STAGE_PREFIX, STORE_UI_KEYS, type StoreExecResult } from '@macontrol/contracts';
import { upstashStore } from '../store/store-redis.vercel';
import { storeService } from '../store/store-service.vercel';

/**
 * Знімок інтерфейсу dev для stage preview (owner, 2026-12-06: «додай і те, що є у деві»). Preview не має свого сервера,
 * тож справжні сторінки бере як копію з префікса dev під `macontrol:mock:preview:snapshot:`. Копія сама себе освіжає
 * (owner, 2026-12-07: «щоб він весь час це робив собі»): ключ, якого немає або чий маркер свіжості минув, читається
 * з dev ще раз. Маркер ставиться через NX, тож за хвилину dev читає лише один запит; решта бере копію. Ключ, якого в dev
 * немає, лишає останню копію (живе ще годину). Пульс агента не копіюється (живого сервера в preview немає). Писати в
 * префікс dev preview не може.
 */
const SNAPSHOT_TTL_SECONDS = 3600;
const FRESH_SECONDS = 60;
const key = (uiKey: string) => `${REDIS_KEY_PREFIX}mock:preview:snapshot:${uiKey}`;
const freshKey = (uiKey: string) => `${REDIS_KEY_PREFIX}mock:preview:snapshot-fresh:${uiKey}`;

const resultOf = (reply: StoreExecResult | undefined) => (reply && 'result' in reply ? reply.result : null);

export const SNAPSHOT_PREFIX = 'preview-snapshot';

export async function readDevSnapshot(keys: string[]): Promise<(string | null)[]> {
  if (!upstashStore.isConfigured) return keys.map(() => null);
  const wanted = keys.filter((k) => k !== STORE_UI_KEYS.alive);
  const replies = await upstashStore.pipeline(
    wanted.flatMap((k) => [
      ['GET', key(k)],
      ['SET', freshKey(k), '1', 'EX', FRESH_SECONDS, 'NX'],
    ]),
  );
  const cached = new Map(wanted.map((k, i) => [k, (resultOf(replies[i * 2]) as string | null) ?? null]));
  // Освіжає той, хто поставив маркер; ключ без копії читається з dev завжди.
  const stale = wanted.filter((k, i) => cached.get(k) === null || resultOf(replies[i * 2 + 1]) === 'OK');
  if (stale.length > 0) {
    const fresh = (await storeService.readOwn(STORE_STAGE_PREFIX.dev, stale)) ?? stale.map(() => null);
    const updates = stale.flatMap((k, i) => (fresh[i] ? [[k, fresh[i]] as const] : []));
    if (updates.length > 0) await upstashStore.pipeline(updates.map(([k, v]) => ['SET', key(k), v, 'EX', SNAPSHOT_TTL_SECONDS]));
    for (const [k, v] of updates) cached.set(k, v);
  }
  return keys.map((k) => cached.get(k) ?? null);
}
