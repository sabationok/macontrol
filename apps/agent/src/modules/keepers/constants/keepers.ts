import { pageId } from '@macontrol/contracts';
/** Id модуля і його сторінки. */
export const KEEPERS_MODULE = 'keepers';

/** Як часто питати macOS, хто тримає Mac без сну. */
export const KEEPERS_POLL_MS = 15_000;

/** Скільки чекати відповіді `pmset`. */
export const KEEPERS_PMSET_TIMEOUT_MS = 5_000;

export const KEEPERS_PMSET_PATH = '/usr/bin/pmset';

/**
 * Скільки після останнього бачення вважати, що екран ще тримають. Chrome відпускає «Video Wake Lock» на ~10 с і
 * бере знову, поки відео грає; одне читання в такий проміжок не має гасити екран посеред фільму.
 */
export const KEEPERS_DISPLAY_GRACE_MS = 60_000;

/** Типи утримань, що не дають заснути системі або екрану. Інші (фонові задачі, мережа) сну не тримають. */
export const KEEPER_SYSTEM_TYPES: readonly string[] = ['PreventUserIdleSystemSleep', 'NoIdleSleepAssertion', 'PreventSystemSleep'];
export const KEEPER_DISPLAY_TYPES: readonly string[] = ['PreventUserIdleDisplaySleep', 'NoDisplaySleepAssertion'];

/** Сторінки «Програми» (запити й дозволи) і «Правила». */
export const KEEPERS_APPS_PAGE = pageId(KEEPERS_MODULE, 'apps');
export const KEEPERS_RULES_PAGE = pageId(KEEPERS_MODULE, 'rules');

/** Як часто перевіряти, чи не вийшов час дозволеного утримання. */
export const KEEPERS_EXPIRY_TICK_MS = 30_000;

/** Скільки записів показують «Останні запити». */
export const KEEPERS_RECENT_LIMIT = 10;

/** Наші власні процеси в утриманнях macOS: їх не питаємо і не показуємо як сторонніх програм. */
export const KEEPERS_OWN_PROCESSES: readonly string[] = ['mc-helper', 'MaControl Helper', 'MaControlHelper', 'mc-worker', 'MaControlWorker', 'MaControl'];
