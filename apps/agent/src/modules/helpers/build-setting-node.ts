import type { SettingDefinition, UiSelect, UiSwitch } from '@macontrol/contracts';

/** Що змінити у вузлі налаштування відносно визначення. */
export interface SettingNodeOptions {
  /** Ключ значення (`<key>Battery` для акумулятора); без нього — `definition.key`. */
  key?: string;
  /** id вузла, коли той самий ключ стоїть на сторінці ще раз (акордеон сесії). */
  id?: string;
  /** Перевизначення для сесії: зміна пише `target: 'session'`, значення й підпис — із `sessionSettings`. */
  target?: 'session';
}

/**
 * Вузол налаштування; key вузла збігається з UiSettingChange. Значення в layout немає (owner, 2026-12-05): клієнт
 * читає його зі стейту за тією ж адресою, куди пише (`settingStatePath`), тож зміна приходить `state.patch` і не
 * міняє `rev` сторінки.
 */
export function buildSettingNode(moduleId: string, definition: SettingDefinition, options: SettingNodeOptions = {}): UiSwitch | UiSelect {
  const base = {
    id: options.id ?? `${moduleId}.${options.key ?? definition.key}`,
    module: moduleId,
    key: options.key ?? definition.key,
    label: definition.label,
    hint: definition.hint,
    icon: definition.icon,
    scope: definition.scope,
    ...(options.target ? { target: options.target } : {}),
  };
  if (definition.type === 'switch') return { ...base, type: 'switch' };
  // Кожен селект посилається на довідник AppState (owner, 2026-12-09): з даних — `definition.dict`, статичні
  // варіанти — `<модуль>.<ключ>` (їх публікує `ModulesService.dictsState`, один на всі варіанти ключа).
  // `options` лишаються запасними для клієнта без довідників.
  return { ...base, type: 'select', options: definition.options, dict: { options: definition.dict ?? settingDictId(moduleId, definition.key) } };
}

/** ID довідника статичних варіантів налаштування: `<модуль>.<ключ>` (`memory.close.wait`). */
export function settingDictId(moduleId: string, key: string): string {
  return `${moduleId}.${key}`;
}
