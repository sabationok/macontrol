import { MEMORY_REPORT_INTERVAL_MS, pageRoute } from '@macontrol/contracts';

/** Id модуля «Памʼять»: префікс налаштувань, namespace бота, джерело сповіщень. */
export const MEMORY_MODULE = 'memory';

export const MEMORY_PAGE = 'memory';
export const MEMORY_HISTORY_PAGE = 'memory-history';
export const MEMORY_SETTINGS_PAGE = 'memory-settings';
/** Шаблон сторінки програми зі списку «Найбільше їдять»: один на всі програми, параметр роуту `key`. */
export const MEMORY_APP_PAGE = 'memory-app';
export const MEMORY_APP_PARAMS = ['key'] as const;
/** Шаблон сторінки групи процесів програми (проєкт node, назва процесу): параметри `key` і `group`. */
export const MEMORY_GROUP_PAGE = 'memory-app-group';
export const MEMORY_GROUP_PARAMS = ['key', 'group'] as const;
/** Адреса сторінки програми: `memory-app/<key>`. */
export const memoryAppRoute = (key: string) => pageRoute(MEMORY_APP_PAGE, MEMORY_APP_PARAMS, { key });
/** Адреса сторінки групи: `memory-app-group/<key>/<group>`. */
export const memoryGroupRoute = (key: string, group: string) => pageRoute(MEMORY_GROUP_PAGE, MEMORY_GROUP_PARAMS, { key, group });

/** Немає нового звіту воркера стільки часу — заміру немає, сторінка каже «немає даних». */
export const MEMORY_STALE_MS = 3 * MEMORY_REPORT_INTERVAL_MS;
/** Скільки програм у колі «Найбільше їдять» (решта — «Інші й система»). */
export const MEMORY_TOP_COUNT = 5;
/** Namespace статистики програм: заміри розміру (`recordGauge`), серія — ключ програми. */
export const MEMORY_APP_STAT_NS = 'memory.apps';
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
