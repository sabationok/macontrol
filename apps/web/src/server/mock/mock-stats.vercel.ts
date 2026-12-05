import 'server-only';
import { REDIS_KEY_PREFIX, type UiChartPoint } from '@macontrol/contracts';
import { upstashStore } from '../store/store-redis.vercel';

/**
 * Мок-API статистики для stage preview (сервера MaControl там немає). Дані генеруються тут, на сервері Vercel, на
 * перший запит і лягають у сховище з TTL; поки ключ живий, усі відкриття бачать ті самі числа. Клієнт (інтерцептор
 * прев'ю) лише питає `/api/mock/stats/<name>` і кладе відповідь у стейт за шляхом, який оголосив мок-модуль.
 */
interface MockStat {
  ttlSeconds: number;
  generate(now: Date): unknown;
}

const MB = 1024 * 1024;
const HOUR = 3_600_000;

/** Останні 12 годин трафіку: прийнято і віддано по годинах, випадково в правдоподібних межах. */
function trafficHourly(now: Date): UiChartPoint[] {
  const hour = Math.floor(now.getTime() / HOUR) * HOUR;
  const points: UiChartPoint[] = [];
  for (let i = 11; i >= 0; i--) {
    const start = new Date(hour - i * HOUR).toISOString();
    points.push({ start, series: 'Прийнято', value: Math.round((30 + Math.random() * 110) * MB) });
    points.push({ start, series: 'Віддано', value: Math.round((4 + Math.random() * 26) * MB) });
  }
  return points;
}

/** Ім'я → генератор. Нова статистика для моку — ще один рядок тут і `stats` у мок-модулі. */
const MOCK_STATS: Record<string, MockStat> = {
  'traffic-hourly': { ttlSeconds: 3600, generate: trafficHourly },
};

const key = (name: string) => `${REDIS_KEY_PREFIX}mock:preview:stats:${name}`;

/** Значення статистики: зі сховища, а немає — згенероване й записане з TTL. Невідоме ім'я — `undefined`. */
export async function readMockStat(name: string): Promise<{ value: unknown; source: 'store' | 'generated' } | undefined> {
  const stat = Object.hasOwn(MOCK_STATS, name) ? MOCK_STATS[name] : undefined;
  if (!stat) return undefined;
  // Без сховища (локальний next dev без ключів) — щоразу нове, але сторінка однаково працює.
  if (!upstashStore.isConfigured) return { value: stat.generate(new Date()), source: 'generated' };
  const cached = await upstashStore.command<string | null>(['GET', key(name)]);
  if (cached) return { value: JSON.parse(cached) as unknown, source: 'store' };
  const value = stat.generate(new Date());
  // NX: два одночасні перші запити не перепишуть одне одного; програв — читає те, що записав переможець.
  const set = await upstashStore.command<string | null>(['SET', key(name), JSON.stringify(value), 'EX', stat.ttlSeconds, 'NX']);
  if (set === 'OK') return { value, source: 'generated' };
  const winner = await upstashStore.command<string | null>(['GET', key(name)]);
  return { value: winner ? (JSON.parse(winner) as unknown) : value, source: 'store' };
}
