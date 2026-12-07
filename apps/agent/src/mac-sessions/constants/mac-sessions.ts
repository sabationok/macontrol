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

/** Чернетки перевизначень наступної сесії: застосовуються на старті і переходять у сесію. */
export const AWAKE_DRAFT_KEY = 'awake.draft';
export const SLEEPER_DRAFT_KEY = 'sleeper.draft';

/** id модулів, чиї сесії веде сервер (ModuleSessionsPort). */
export const AWAKE_MODULE = 'awake';
export const SLEEP_MODULE = 'sleep';

/**
 * Ключі плану сесії (тривалість): вони не діють на сесію, що вже йде (час іде від старту), а задають наступну. Тож
 * перевизначення для них завжди пише чернетку, навіть під час сесії.
 */
export const PLAN_SETTING_KEYS: Readonly<Record<string, readonly string[]>> = { awake: ['duration'], sleep: ['minutes'] };

export const AWAKE_DEFAULT_DURATION = '2h';
export const BATTERY_STOP_DEFAULT = 10;
export const BATTERY_WARN_DEFAULT = 25;

/**
 * Налаштування `модуль.ключ`, що входять у знімок охорони воркера: їх зміна — новий знімок. `<key>Battery` — значення
 * від акумулятора налаштувань з `power: 'both'`.
 * Кінець сесії, ранній стоп за батареєю чи нагрівом і пауза перед сном (1,5 с) — у воркері (Guard/SessionGuard.swift).
 */
export const GUARD_SETTING_KEYS: readonly string[] = [
  'awake.batteryDim',
  'awake.batteryStop',
  'awake.displayOff',
  'awake.displayOffBattery',
  'awake.lockOnLidClose',
  'awake.lockOnLidCloseBattery',
  'awake.thermalStop',
  'awake.thermalStopBattery',
  'system.batteryWarn',
  'sleep.sleepOnBattery',
  'sleep.sleepOnHeat',
  'sleep.sleepOnHeatBattery',
];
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
  emergencyStop: 'зупинено аварійно з термінала',
} as const;

/** Причина відмови перевизначення, поки сесія йде: змінити можна лише на паузі. */
export const SESSION_RUNNING_REFUSAL = 'Сесія йде: постав її на паузу, щоб змінити';

/** «Стишувати звук наприкінці» Sleeper: за скільки до сну починати, як часто кроком, і коли повернути після сну. */
export const FADE_WINDOW_MS = 5 * 60_000;
export const FADE_TICK_MS = 10_000;
export const FADE_RESTORE_AFTER_SLEEP_MS = 15_000;
/** Гучність відійшла від нашої більше ніж на стільки — її змінили вручну. */
export const FADE_USER_TOLERANCE = 3;
