/**
 * Порядок модулів у бічному меню за замовчуванням: єдине місце в коді, що знає порядок (записано з порядку
 * реєстрації модулів на 2026-12-11). Новий модуль без рядка в `module_order` стає на своє місце тут, а не в кінець.
 * Нові модулі додаються сюди.
 */
export const DEFAULT_MODULE_ORDER: string[] = [
  'awake',
  'sleep',
  'keepers',
  'media',
  'system',
  'telegram',
  'groups',
  'bot',
  'webui',
  'relay',
  'tailscale',
  'proximity',
  'traffic',
  'memory',
  'permissions',
  'security',
  'debug',
  'guard',
];

/** Крок позицій у `module_order`. */
export const MODULE_ORDER_STEP = 10;
