import { pageRoute, type TrafficZone, type UiOption, pageId } from '@macontrol/contracts';

export const TRAFFIC_MODULE = 'traffic';
export const TRAFFIC_PAGE = 'traffic';
export const TRAFFIC_LIMITS_PAGE = pageId(TRAFFIC_MODULE, 'limits');
export const TRAFFIC_NETWORKS_PAGE = pageId(TRAFFIC_MODULE, 'networks');
/** Сторінка однієї мережі з реєстру (детальна, під «Мережі»). */
export const trafficNetworkPage = (id: number) => pageId(TRAFFIC_MODULE, `network-${id}`);

/**
 * Байти програм: value — назва програми, status — напрям (`in` / `out`), seriesKey — мережа (`costly` / `free`).
 * Підсумки зон пишуться з subjectType `zone`.
 * Пише лише `TrafficService.ingest`.
 */
export const TRAFFIC_STAT_NS = 'traffic.apps';
export const TRAFFIC_IN = 'in';
export const TRAFFIC_OUT = 'out';
export const TRAFFIC_COSTLY = 'costly';
export const TRAFFIC_FREE = 'free';
export const TRAFFIC_ZONE_SUBJECT = 'zone';
export const TRAFFIC_ZONE_SERIES = {
  mac: 'zone.mac',
  lan: 'zone.lan',
  internet: 'zone.internet',
} as const satisfies Record<TrafficZone, string>;

export const KB = 1024;
export const MB = KB * 1024;
export const GB = MB * 1024;

/** Ключ програми в id сторінки й шляхах стейту: назва без пробілів і крапок («Google Chrome» → `google-chrome`). */
export const trafficAppKey = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'app';
/** Шаблон сторінки програми з «Програми сьогодні» (детальна, під «Оглядом»): один на всі програми, параметр `key`. */
export const TRAFFIC_APP_PAGE = pageId(TRAFFIC_MODULE, 'app');
export const TRAFFIC_APP_PARAMS = ['key'] as const;
/** Адреса сторінки програми: `traffic/app/<key>`. */
export const trafficAppRoute = (name: string) => pageRoute(TRAFFIC_APP_PAGE, TRAFFIC_APP_PARAMS, { key: trafficAppKey(name) });
/** Довідник варіантів ліміту програми в модулі: `appLimit.<key>` (спільні варіанти й свій розмір, якщо його задано). */
export const trafficAppLimitDict = (key: string) => `appLimit.${key}`;
/** Як довго тримати порахований графік програми, перш ніж перечитати статистику. */
export const TRAFFIC_APP_STATS_TTL_MS = 60_000;

/** Частка ліміту, з якої рядок жовтий, і з якої червоний. */
export const TRAFFIC_WARN_AT = 0.8;
export const TRAFFIC_ALERT_AT = 1;

/** Ліміт на день у МБ; `disabled` — без ліміту програми. Спільні для мереж і програм. */
export const TRAFFIC_LIMIT_DISABLED = 'disabled';
export const TRAFFIC_LIMIT_OPTIONS: UiOption[] = [
  { value: TRAFFIC_LIMIT_DISABLED, label: 'Без ліміту' },
  { value: '500', label: '500 МБ / день' },
  { value: '1024', label: '1 ГБ / день' },
  { value: '2048', label: '2 ГБ / день' },
  { value: '5120', label: '5 ГБ / день' },
];

export const TRAFFIC_STAT_KINDS = {
  [TRAFFIC_STAT_NS]: 'counter',
} as const;

/** Джерела даних модуля (`ModuleManifest.data`): сторінки просять їх за запитом, у стейті цих чисел немає. */
export const TRAFFIC_DATA = { overview: 'overview', app: 'app', limits: 'limits', networks: 'networks' } as const;
export type TrafficDataName = (typeof TRAFFIC_DATA)[keyof typeof TRAFFIC_DATA];
/** Id джерела для `UiDataSpec.source` і `DataStaleEvent`: `traffic.overview`. */
export const trafficDataSource = (name: TrafficDataName) => `${TRAFFIC_MODULE}.${name}`;
