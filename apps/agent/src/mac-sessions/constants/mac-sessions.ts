/** Ключі збережених сесій у таблиці settings: сесія переживає перезапуск сервера. */
export const MAC_SESSIONS_STORE = 'mac-sessions';
export const AWAKE_SESSION_KEY = 'awake';

/**
 * Скорочення з «Команд», які створює власник (один раз, вручну). Сервер лише запускає їх за подіями Awake;
 * якщо скорочення немає, в журналі буде запис, а сесія йде далі.
 */
export const SHORTCUT = {
  focusSleepOn: 'mc-focus-sleep-on',
  focusSleepOff: 'mc-focus-sleep-off',
  awakeStart: 'mc-awake-start',
  awakeStop: 'mc-awake-stop',
} as const;
export const SLEEPER_SESSION_KEY = 'sleeper';

export const AWAKE_DEFAULT_DURATION = '2h';
export const BATTERY_STOP_DEFAULT = 10;
export const BATTERY_WARN_DEFAULT = 25;
/** «Гасити екран під час сесії»: '-1' — як у системі. */
export const AWAKE_DISPLAY_OFF_DEFAULT = '-1';
/** Awake повертає сон при критичному нагріві; налаштування для цього немає. */
export const AWAKE_THERMAL_STOP = 'critical' as const;
/** Значення за замовчуванням налаштувань Sleeper «Приспати раніше» (як у sleep-settings). */
export const SLEEPER_BATTERY_DEFAULT = '10';
export const SLEEPER_HEAT_DEFAULT = 'critical';

/**
 * Налаштування `модуль.ключ`, що входять у знімок охорони воркера: їх зміна — новий знімок.
 * Кінець сесії, ранній стоп за батареєю чи нагрівом і пауза перед сном (1,5 с) — у воркері (Guard/SessionGuard.swift).
 */
export const GUARD_SETTING_KEYS: readonly string[] = ['awake.batteryStop', 'awake.displayOff', 'awake.lockOnLidClose', 'system.batteryWarn', 'sleep.sleepOnBattery', 'sleep.sleepOnHeat'];
/** Скільки id подій воркера пам'ятаємо: та сама подія може прийти наживо і ще раз у `hello.pending`. */
export const GUARD_SEEN_LIMIT = 100;

/** Причини завершення: потрапляють в історію і Telegram. */
export const STOP_REASON = {
  manual: 'зупинено вручну',
  timer: 'таймер завершився',
  restart: 'перезапуск',
  sleeper: 'Sleeper',
  awake: 'сесія Awake',
  cancelled: 'скасовано',
  asleep: 'Mac заснув',
  lowBattery: 'низький заряд',
  overheat: 'перегрів',
  interrupted: 'перервано',
} as const;
