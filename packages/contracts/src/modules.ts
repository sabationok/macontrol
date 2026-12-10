// Декларативні налаштування модуля. Хост сам малює їх на сторінці «Налаштування» в секції модуля
// і зберігає за ключем `<module>.<key>`. Модуль лише читає значення.

export type SettingValue = string | number | boolean;

interface SettingBase {
  key: string;
  label: string;
  hint?: string;
  icon?: { symbol: string; tone: import('./ui').UiTone };
  /** local — налаштування видно лише на Mac і в локальному Web UI (напр. довірені мережі), не на Vercel; mac — лише в SwiftUI, змінити можна з Mac або Telegram. */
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
   * Залежить від джерела живлення. `both` — два значення: `<key>` від мережі і `<key>Battery` від акумулятора
   * (вузол для акумулятора має key `<key>Battery`). `battery` — лише від акумулятора (поріг заряду), ключ `<key>`.
   * Немає — одне значення на обидва.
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

/** Суфікс ключа значення від акумулятора для `power: 'both'`. */
export const BATTERY_KEY_SUFFIX = 'Battery';

export interface SwitchSetting extends SettingBase {
  type: 'switch';
  default: boolean;
}

export interface SelectSetting extends SettingBase {
  type: 'select';
  default: string;
  /** Запасні варіанти і перевірка значення; коли варіанти залежать від даних, вузол бере їх з довідника `dict`. */
  options: import('./ui').UiOption[];
  /**
   * ID довідника варіантів у AppState (`dicts.options['<модуль>.<назва>']`), коли варіанти залежать від даних (пристрої
   * поруч): розмітка збирається раз, тож свіжі варіанти вузол бере звідти. Модуль дає їх у `dicts()`.
   */
  dict?: string;
}

export type SettingDefinition = SwitchSetting | SelectSetting;
