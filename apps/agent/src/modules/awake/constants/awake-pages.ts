/** Сторінка графіків Awake (спільний лейаут статистики). */
export const AWAKE_TRACKING_PAGE = 'tracking';
/** Сторінка списку сесій Awake. */
export const AWAKE_HISTORY_PAGE = 'awake-history';
/** Вкладка «Налаштування» Awake: значення за замовчуванням для всіх сесій (id лишився з «Налаштувань сесії»). */
export const AWAKE_SETTINGS_PAGE = 'session-settings';
/**
 * Налаштування Awake, що залежать від джерела живлення: блок «Від мережі | Від акумулятора» у вкладці «Налаштування»
 * і той самий блок в акордеоні сесії.
 */
export const AWAKE_POWER_KEYS = ['duration', 'displayOff', 'batteryDim', 'lockOnLidClose', 'batteryStop', 'thermalStop'] as const;
/** Пояснення під рядком «Зараз: …» вкладки «Налаштування». */
export const POWER_NOW_TEXT = 'Сесія сама бере налаштування свого джерела, коли підключиш чи відключиш живлення.';
