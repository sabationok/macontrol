import type { SelectSetting, SettingDefinition, SettingValue, UiOption } from '@macontrol/contracts';

/** Варіант select, що на дроті означає `null` («як у системі», «за замовчуванням», «усі», «без обмеження»). */
export const NULL_OPTION = 'null';

const NUMERIC = /^-?\d+(\.\d+)?$/;

/** Слова, що стоять поряд із числами у числовому select: явні значення вибору, не числа. */
export const OPTION_WORDS: readonly string[] = ['all', 'unlimited', 'system', 'disabled', 'default'];

const isWordOption = (value: string) => value === NULL_OPTION || OPTION_WORDS.includes(value);

/** Є числові варіанти, решта — слова чи `'null'`: значення select — число, слова лишаються рядками. Select із довідником (`dict`) — завжди рядок. */
export function isNumericSelect(definition: SelectSetting): boolean {
  if (definition.dict || definition.options.length === 0) return false;
  return definition.options.some((option) => NUMERIC.test(option.value)) && definition.options.every((option) => isWordOption(option.value) || NUMERIC.test(option.value));
}

/** Число з налаштування або `null`, коли там слово (`'all'`, `'unlimited'`…) чи нічого. */
export function settingNumber(value: SettingValue | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Рядок варіанта (дріт) → значення: число, `null` або рядок. Значення, що не рядок, і не-select лишаються як є. */
export function decodeSettingValue(definition: SettingDefinition, wire: SettingValue): SettingValue {
  if (definition.type !== 'select' || typeof wire !== 'string') return wire;
  if (wire === NULL_OPTION && definition.options.some((option) => option.value === NULL_OPTION)) return null;
  return isNumericSelect(definition) && NUMERIC.test(wire) ? Number(wire) : wire;
}

/** Декодоване значення варіанта. */
export function optionValue(definition: SelectSetting, option: UiOption): SettingValue {
  return decodeSettingValue(definition, option.value);
}

/** Значення → рядок варіанта на дроті (для підписів): `null` → `'null'`, число → рядок. */
export function encodeOptionValue(value: SettingValue): string {
  return value === null ? NULL_OPTION : String(value);
}
