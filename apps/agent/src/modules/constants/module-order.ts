/**
 * Порядок модулів у бічному меню за замовчуванням: єдине місце в коді, що знає порядок (порядок власника з Mac-аппки, 2026-12-16). Новий модуль без рядка в `module_order` стає на своє місце тут, а не в кінець.
 * Нові модулі додаються сюди.
 */
export const DEFAULT_MODULE_ORDER: string[] = [
  'bot',
  'awake',
  'sleep',
  'proximity',
  'webui',
  'keepers',
  'telegram',
  'groups',
  'relay',
  'tailscale',
  'media',
  'system',
  'traffic',
  'memory',
  'permissions',
  'security',
  'debug',
  'guard',
];

/** Крок позицій у `module_order`. */
export const MODULE_ORDER_STEP = 10;
