import 'server-only';
import { REDIS_KEY_PREFIX } from '@macontrol/contracts';
import { getStoreClient, isStoreConfigured } from '../store/store-provider.vercel';

/**
 * Мок-API статистики для stage preview (сервера MaControl там немає). Дані генеруються тут, на сервері Vercel, на
 * перший запит і лягають у сховище з TTL; поки ключ живий, усі відкриття бачать ті самі числа. Клієнт (інтерцептор
 * прев'ю) лише питає `/api/mock/stats/<name>` і кладе відповідь у стейт за шляхом, який оголосив мок-модуль.
 */
interface MockStat {
  ttlSeconds: number;
  generate(now: Date): unknown;
}

/**
 * Ім'я → генератор. Нова статистика для моку — ще один рядок тут і `stats` у мок-модулі. Порожньо: трафік
 * став справжнім модулем сервера з погодинним графіком зі статистики.
 */
const MOCK_STATS: Record<string, MockStat> = {};

const key = (name: string) => `${REDIS_KEY_PREFIX}mock:preview:stats:${name}`;

/** Значення статистики: зі сховища, а немає — згенероване й записане з TTL. Невідоме ім'я — `undefined`. */
export async function readMockStat(name: string): Promise<{ value: unknown; source: 'store' | 'generated' } | undefined> {
  const stat = Object.hasOwn(MOCK_STATS, name) ? MOCK_STATS[name] : undefined;
  if (!stat) return undefined;
  // Без сховища (локальний next dev без ключів) — щоразу нове, але сторінка однаково працює.
  if (!isStoreConfigured()) return { value: stat.generate(new Date()), source: 'generated' };
  const cached = await getStoreClient().command<string | null>(['GET', key(name)]);
  if (cached) return { value: JSON.parse(cached) as unknown, source: 'store' };
  const value = stat.generate(new Date());
  // NX: два одночасні перші запити не перепишуть одне одного; програв — читає те, що записав переможець.
  const set = await getStoreClient().command<string | null>(['SET', key(name), JSON.stringify(value), 'EX', stat.ttlSeconds, 'NX']);
  if (set === 'OK') return { value, source: 'generated' };
  const winner = await getStoreClient().command<string | null>(['GET', key(name)]);
  return { value: winner ? (JSON.parse(winner) as unknown) : value, source: 'store' };
}
