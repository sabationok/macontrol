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

/** The manifests sorted by `DEFAULT_MODULE_ORDER`; ids outside it keep their relative order at the end. */
export function sortByManifestsOrder<T extends { id: string }>(modules: readonly T[]): T[] {
  const rank = (id: string) => {
    const index = DEFAULT_MODULE_ORDER.indexOf(id);
    return index === -1 ? DEFAULT_MODULE_ORDER.length : index;
  };
  return modules.map((module, position) => ({ module, position })).sort((a, b) => rank(a.module.id) - rank(b.module.id) || a.position - b.position).map(({ module }) => module);
}
