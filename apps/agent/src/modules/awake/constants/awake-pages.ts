import { pageId } from '@macontrol/contracts';
import { AWAKE_MODULE } from '../../../mac-sessions/constants/mac-sessions';
/** Сторінка графіків Awake (спільний лейаут статистики). */
export const AWAKE_TRACKING_PAGE = pageId(AWAKE_MODULE, 'tracking');
/** Сторінка списку сесій Awake. */
export const AWAKE_HISTORY_PAGE = pageId(AWAKE_MODULE, 'history');
/** Вкладка «Налаштування» Awake: значення за замовчуванням для всіх сесій (id лишився з «Налаштувань сесії»). */
export const AWAKE_PAGE = AWAKE_MODULE;
export const AWAKE_LOG_PAGE = pageId(AWAKE_MODULE, 'log');
export const AWAKE_SETTINGS_PAGE = pageId(AWAKE_MODULE, 'settings');
/**
 * Налаштування Awake, що залежать від джерела живлення: блок «Від мережі | Від акумулятора» у вкладці «Налаштування»
 * і той самий блок в акордеоні сесії.
 */
export const AWAKE_POWER_KEYS = ['duration', 'display.off', 'battery.dim', 'lock.lidClose', 'pause.lidClose', 'stop.battery', 'stop.thermal'] as const;
/** Пояснення під рядком «Зараз: …» вкладки «Налаштування». */
export const POWER_NOW_TEXT = 'Сесія сама бере налаштування свого джерела, коли підключиш чи відключиш живлення.';
