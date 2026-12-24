import type { PowerVariant, SettingDefinition, UiInput, UiSelect, UiSwitch } from '@macontrol/contracts';

/** Що змінити у вузлі налаштування відносно визначення. */
export interface SettingNodeOptions {
  /** Варіант за джерелом живлення для `power: 'both'`: вузол шле його в `UiSettingChange.power`. */
  power?: PowerVariant;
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
export function buildSettingNode(moduleId: string, definition: SettingDefinition, options: SettingNodeOptions = {}): UiSwitch | UiSelect | UiInput {
  const base = {
    id: options.id ?? definition.key,
    module: moduleId,
    key: definition.key,
    label: definition.label,
    hint: definition.hint,
    icon: definition.icon,
    scope: definition.scope,
    ...(options.target ? { target: options.target } : {}),
    ...(options.power && definition.power === 'both' ? { power: options.power } : {}),
  };
  if (definition.type === 'text') return { ...base, type: 'input', kind: 'text' };
  if (definition.type === 'time') return { ...base, type: 'input', kind: 'time', confirmLabel: 'Зберегти' };
  if (definition.type === 'switch') return { ...base, type: 'switch' };
  // Кожен селект посилається на довідник AppState (owner, 2026-12-09): з даних — `definition.dict`, статичні
  // варіанти — `<модуль>.<ключ>` (їх публікує `ModulesService.dictsState`, один на всі варіанти ключа).
  // `options` лишаються запасними для клієнта без довідників.
  return {
    ...base,
    type: 'select',
    options: definition.options,
    ...(definition.custom ? { custom: definition.custom } : {}),
    dict: { options: definition.dict ?? settingDictId(moduleId, definition.key) },
  };
}

/** ID довідника статичних варіантів налаштування: `<модуль>.<ключ>` (`memory.close.wait`). */
export function settingDictId(moduleId: string, key: string): string {
  return `${moduleId}.${key}`;
}
