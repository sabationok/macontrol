import { MEMORY_REPORT_INTERVAL_MS, pageRoute, pageId } from '@macontrol/contracts';

/** Id модуля «Ресурси» (памʼять і процесор): префікс налаштувань, namespace бота, джерело сповіщень. */
export const MEMORY_MODULE = 'memory';

export const MEMORY_PAGE = 'memory';
export const MEMORY_HISTORY_PAGE = pageId(MEMORY_MODULE, 'history');
export const MEMORY_SETTINGS_PAGE = pageId(MEMORY_MODULE, 'settings');
/** Шаблон сторінки програми зі списку «Найбільше їдять»: один на всі програми, параметр роуту `key`. */
export const MEMORY_APP_PAGE = pageId(MEMORY_MODULE, 'app');
export const MEMORY_APP_PARAMS = ['key'] as const;
/** Шаблон сторінки групи процесів програми (проєкт node, назва процесу): параметри `key` і `group`. */
export const MEMORY_GROUP_PAGE = pageId(MEMORY_MODULE, 'app', 'group');
export const MEMORY_GROUP_PARAMS = ['key', 'group'] as const;
/** Ресурси зі своєю сторінкою (смужка огляду → «Деталі»): один будівник, id сторінки — `memory.resource.<kind>`. */
export const MEMORY_RESOURCE_KINDS = ['cpu', 'memory', 'swap'] as const;
export type MemoryResourceKind = (typeof MEMORY_RESOURCE_KINDS)[number];
export const MEMORY_RESOURCE_PAGE = pageId(MEMORY_MODULE, 'resource');
export const memoryResourcePage = (kind: MemoryResourceKind) => pageId(MEMORY_MODULE, 'resource', kind);
/** Адреса сторінки ресурсу: роут сторінки без параметрів, тобто її id. */
export const memoryResourceRoute = (kind: MemoryResourceKind) => pageRoute(memoryResourcePage(kind));
/** Вкладка «Програми»: усі програми з памʼяттю й процесором. */
export const MEMORY_APPS_PAGE = pageId(MEMORY_MODULE, 'apps');
/** Детальна сторінка закривального рядка «Система» під списком програм. */
export const MEMORY_SYSTEM_PAGE = pageId(MEMORY_MODULE, 'system');
/** Детальна сторінка шматка кола «Інші й система»: решта зайнятої памʼяті — система й програми поза колом. */
export const MEMORY_OTHERS_PAGE = pageId(MEMORY_MODULE, 'others');
/** Адреса сторінки програми: `memory.app/<key>`. */
export const memoryAppRoute = (key: string) => pageRoute(MEMORY_APP_PAGE, MEMORY_APP_PARAMS, { key });
/** Адреса сторінки групи: `memory.app.group/<key>/<group>`. */
export const memoryGroupRoute = (key: string, group: string) => pageRoute(MEMORY_GROUP_PAGE, MEMORY_GROUP_PARAMS, { key, group });

/** Процесор Mac разом (% усіх ядер) від цього — «високий»: смужка жовтіє, підпис «високе». */
export const MEMORY_CPU_HIGH_PERCENT = 80;
/** Від цього — «критичний»: смужка червоніє. */
export const MEMORY_CPU_ALERT_PERCENT = 95;

/** Немає нового звіту воркера стільки часу — заміру немає, сторінка каже «немає даних». */
export const MEMORY_STALE_MS = 3 * MEMORY_REPORT_INTERVAL_MS;
/** Скільки програм у колі «Найбільше їдять» (решта — «Інші й система»). */
export const MEMORY_TOP_COUNT = 5;
export const MEMORY_TOTAL_STAT_NS = 'memory.total';
export const MEMORY_TOTAL_SERIES = 'mac';
/** Namespace статистики програм: заміри розміру (`recordGaugeSample`), серія — ключ програми. */
export const MEMORY_APP_STAT_NS = 'memory.apps';
/** Програми менші за це не мають своєї серії історії: їх сума — одна серія `rest`. */
export const MEMORY_TRACK_MIN_BYTES = 10 * 1024 * 1024;
/** Серія в `MEMORY_APP_STAT_NS`: сума програм менших за `MEMORY_TRACK_MIN_BYTES`. */
export const MEMORY_APP_REST_SERIES = 'rest';
export const MEMORY_GROUP_STAT_NS = 'memory.groups';
export const memoryGroupSeriesKey = (appKey: string, groupKey: string) => `${appKey}/${groupKey}`;
export const MEMORY_ROW_STAT_NS = 'memory.rows';
export const memoryRowSeriesKey = (appKey: string, groupKey: string, rowId: string) => `${appKey}/${groupKey}/${rowId}`;
export const MEMORY_OTHERS_TITLE = 'Інші';
/** Як довго тримати порахований графік програми, перш ніж перечитати статистику. */
export const MEMORY_APP_STATS_TTL_MS = 60_000;
/** За яке вікно дивитись, чи програма росте. */
export const MEMORY_TREND_WINDOW_MS = 30 * 60_000;
/** Ріст більший за це (і за `MEMORY_TREND_MIN_BYTES`) — «росте». */
export const MEMORY_TREND_RATIO = 0.15;
export const MEMORY_TREND_MIN_BYTES = 512 * 1024 ** 2;
/** Скільки днів тримати події в історії. */
export const MEMORY_EVENTS_KEEP_DAYS = 30;
/** Скільки подій показувати на сторінці «Історія». */
export const MEMORY_EVENTS_SHOWN = 50;
/** Скільки секунд чекати мʼякого закриття (⌘Q), перш ніж закрити примусово. */
export const MEMORY_QUIT_GRACE_SECONDS = 5;
/** Назва, під якою в «Найбільше їдять» стоїть сам MaControl (сервер і воркер); його закрити не можна. */
export const MEMORY_SELF_TITLE = 'MaControl';

export const MEMORY_STAT_KINDS = {
  [MEMORY_TOTAL_STAT_NS]: 'gauge',
  [MEMORY_APP_STAT_NS]: 'gauge',
  [MEMORY_GROUP_STAT_NS]: 'gauge',
  [MEMORY_ROW_STAT_NS]: 'gauge',
} as const;

/** Джерела даних модуля (`ModuleManifest.data`): сторінки просять їх за запитом, у стейті цих чисел немає. */
export const MEMORY_DATA = { overview: 'overview', app: 'app', group: 'group', events: 'events' } as const;
export type MemoryDataName = (typeof MEMORY_DATA)[keyof typeof MEMORY_DATA];
/** Id джерела для `UiDataSpec.source` і `DataStaleEvent`: `memory.overview`. */
export const memoryDataSource = (name: MemoryDataName) => `${MEMORY_MODULE}.${name}`;
