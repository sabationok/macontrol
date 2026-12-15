import { pageId } from '@macontrol/contracts';
/** Сторінка графіків Sleeper (спільний лейаут статистики). */
export const SLEEP_TRACKING_PAGE = pageId('sleep', 'tracking');
/** Вкладка «Налаштування» Sleeper: значення за замовчуванням для всіх таймерів. */
export const SLEEP_SETTINGS_PAGE = pageId('sleep', 'settings');
/** Як AWAKE_POWER_KEYS: блок у вкладці «Налаштування» і в акордеоні сесії. */
export const SLEEP_HISTORY_PAGE = pageId('sleep', 'history');
export const SLEEP_TIMER_PAGE = pageId('sleep', 'timer');
/** Як AWAKE_POWER_KEYS: блок у вкладці «Налаштування» і в акордеоні сесії. */
export const SLEEP_POWER_KEYS = ['minutes', 'fadeSound', 'sleepOnBattery', 'sleepOnHeat'] as const;
