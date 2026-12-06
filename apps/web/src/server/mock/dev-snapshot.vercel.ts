import 'server-only';
import { REDIS_KEY_PREFIX, STORE_STAGE_PREFIX, STORE_UI_KEYS } from '@macontrol/contracts';
import { upstashStore } from '../store/store-redis.vercel';
import { storeService } from '../store/store-service.vercel';

/**
 * Знімок інтерфейсу dev для stage preview (owner, 2026-12-06: «додай і те, що є у деві»). Preview не має свого сервера,
 * тож справжні сторінки бере як застиглу копію: ключ UI, якого ще немає в знімку, читається з префікса dev один раз і
 * лягає під `macontrol:mock:preview:snapshot:` з TTL. Поки знімок живий, dev більше не читається; пульс агента не
 * копіюється (живого сервера в preview немає). Писати в префікс dev preview не може.
 */
const SNAPSHOT_TTL_SECONDS = 3600;
const key = (uiKey: string) => `${REDIS_KEY_PREFIX}mock:preview:snapshot:${uiKey}`;

export const SNAPSHOT_PREFIX = 'preview-snapshot';

export async function readDevSnapshot(keys: string[]): Promise<(string | null)[]> {
  if (!upstashStore.isConfigured) return keys.map(() => null);
  const wanted = keys.map((k) => (k === STORE_UI_KEYS.alive ? null : k));
  const cached = await Promise.all(wanted.map((k) => (k ? upstashStore.command<string | null>(['GET', key(k)]) : null)));
  const misses = wanted.filter((k, i): k is string => k !== null && cached[i] === null);
  if (misses.length === 0) return cached;
  const fresh = (await storeService.readOwn(STORE_STAGE_PREFIX.dev, misses)) ?? misses.map(() => null);
  const byKey = new Map(misses.map((k, i) => [k, fresh[i]]));
  // NX: перший запит фіксує знімок; одночасний другий лише прочитає те саме з dev.
  await Promise.all([...byKey].map(([k, v]) => (v ? upstashStore.command(['SET', key(k), v, 'EX', SNAPSHOT_TTL_SECONDS, 'NX']) : null)));
  return wanted.map((k, i) => (k ? (cached[i] ?? byKey.get(k) ?? null) : null));
}
