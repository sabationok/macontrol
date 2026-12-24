// Декларативні налаштування модуля. Хост сам малює їх на сторінці «Налаштування» в секції модуля
// і зберігає за ключем `<module>.<key>`. Модуль лише читає значення.

/** `null` — «як у системі», «за замовчуванням», «без кінця» (без магічних значень: `'-1'`, `'default'`). */
export type SettingValue = string | number | boolean | null;

/** Варіант значення за джерелом живлення. */
export type PowerVariant = 'ac' | 'battery';

/** Який варіант пише чи читає контрол: конкретний або поточний (`mac.power.source`). */
export type SettingPowerRef = PowerVariant | 'current';


interface SettingBase {
  key: string;
  label: string;
  hint?: string;
  icon?: { symbol: string; tone: import('./ui').UiTone };
  /** local — налаштування видно лише на Mac і в локальному Web UI, не на Vercel; mac — лише в SwiftUI, змінити можна з Mac або Telegram. */
  scope?: import('./ui').UiScope;
  /**
   * Id сторінки модуля, де модуль сам показує це налаштування (через ctx.settingNode).
   * Тоді хост не дублює його на сторінці «Налаштування».
   */
  page?: string;
  /**
   * Окрема секція на сторінці «Налаштування» замість секції модуля, коли налаштування стосується не модуля, а всього
   * застосунку (напр. «Інтерфейс»). Ключ значення лишається `<module>.<key>`. З `page` не поєднується.
   */
  section?: SettingSection;
  /**
   * Залежить від джерела живлення. `both` — два значення: `{ ac, battery }` у стейті, рядки БД `<key>` і
   * `<key>@battery` (вузол обирає варіант полем `power`). `battery` — лише від акумулятора (поріг заряду), ключ
   * `<key>`. Немає — одне значення на обидва.
   */
  power?: SettingPower;
}

/** Спільна секція «Налаштувань» для налаштувань кількох модулів; див. `SettingBase.section`. */
export interface SettingSection {
  id: string;
  title: string;
}

/** Як налаштування залежить від джерела живлення; див. `SettingBase.power`. */
export type SettingPower = 'both' | 'battery';

/** Суфікс рядка БД для варіанта від акумулятора: `<key>@battery` (ac — просто `<key>`). */
export const POWER_DB_SUFFIX = '@battery';

/** Ключ рядка БД налаштування за джерелом живлення: `<key>` для ac і `<key>@battery` для battery. */
export function settingDbKey(definition: Pick<SettingBase, 'key' | 'power'>, power: PowerVariant = 'ac'): string {
  return definition.power === 'both' && power === 'battery' ? `${definition.key}${POWER_DB_SUFFIX}` : definition.key;
}

export interface SwitchSetting extends SettingBase {
  type: 'switch';
  default: boolean;
}

export interface SelectSetting extends SettingBase {
  type: 'select';
  /** Декодоване значення: число для числових варіантів, `null` для варіанта `'null'`, інакше рядок. */
  default: string | number | null;
  /** Запасні варіанти і перевірка значення; коли варіанти залежать від даних, вузол бере їх з довідника `dict`. */
  options: import('./ui').UiOption[];
  custom?: import('./ui').UiSelectCustom;
  /**
   * ID довідника варіантів у AppState (`<модуль>.options.<назва>`), коли варіанти залежать від даних (пристрої
   * поруч): розмітка збирається раз, тож свіжі варіанти вузол бере звідти. Модуль дає їх у `dicts()`.
   */
  dict?: string;
}

export interface TextSetting extends SettingBase {
  type: 'text';
  default: string;
}

/** Налаштування часу у форматі `HH:MM`. */
export interface TimeSetting extends SettingBase {
  type: 'time';
  default: string;
}

export type SettingDefinition = SwitchSetting | SelectSetting | TextSetting | TimeSetting;
