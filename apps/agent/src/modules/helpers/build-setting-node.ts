import { defineBind, defineProps } from '@macontrol/contracts';
import type { SettingDefinition, SettingValue, UiSelect, UiSwitch } from '@macontrol/contracts';

/** Що змінити у вузлі налаштування відносно визначення. */
export interface SettingNodeOptions {
  /** Ключ значення (`<key>Battery` для акумулятора); без нього — `definition.key`. */
  key?: string;
  /** id вузла, коли той самий ключ стоїть на сторінці ще раз (акордеон сесії). */
  id?: string;
  /** Перевизначення для сесії: без прив'язки до `modules.<module>.<key>` (там значення за замовчуванням). */
  target?: 'session';
  hint?: string;
}

/** Вузол налаштування на сторінці «Налаштування»; key вузла збігається з UiSettingChange. */
export function buildSettingNode(
  moduleId: string,
  definition: SettingDefinition,
  value: SettingValue,
  options: SettingNodeOptions = {},
): UiSwitch | UiSelect {
  const key = options.key ?? definition.key;
  const base = {
    id: options.id ?? `${moduleId}.${key}`,
    module: moduleId,
    key,
    label: definition.label,
    hint: options.hint ?? definition.hint,
    icon: definition.icon,
    scope: definition.scope,
    ...(options.target ? { target: options.target } : {}),
  };
  if (definition.type === 'switch') {
    if (options.target) return { ...base, type: 'switch', value: value === true };
    // Значення ще й зі стейту (`modules.<module>.<key>`): перемикач міняється з патчем, не чекаючи сторінки.
    const bind = defineBind('switch', `modules.${moduleId}.${key}`, { true: 'on', false: 'off' }, 'off');
    return { ...base, type: 'switch', value: value === true, bind };
  }
  if (options.target) return { ...base, type: 'select', value: String(value), options: definition.options };
  // Як і перемикач: значення зі стейту, тож зміна налаштування не міняє саму сторінку.
  const bind = defineProps<UiSelect>({ value: `modules.${moduleId}.${key}` });
  return { ...base, type: 'select', value: String(value), options: definition.options, bind };
}
