/** Ключі збережених сесій у таблиці settings: сесія переживає перезапуск сервера. */
export const MAC_SESSIONS_STORE = 'mac-sessions';
export const AWAKE_SESSION_KEY = 'awake';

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
 * Налаштування `модуль.ключ`, що входять у знімок охорони воркера: їх зміна — новий знімок (для обох варіантів живлення:
 * `power` у зміні, не в ключі).
 * Кінець сесії, ранній стоп за батареєю чи нагрівом і пауза перед сном (1,5 с) — у воркері (Plugins/Sleeper).
 */
export const GUARD_SETTING_KEYS: readonly string[] = [
  'awake.battery.dim',
  'awake.stop.battery',
  'awake.display.off',
  'awake.lock.lidClose',
  'awake.pause.lidClose',
  'awake.stop.thermal',
  'system.battery.warn',
  'sleep.fadeSound',
  'sleep.sleepOnBattery',
  'sleep.sleepOnHeat',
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

/** Скільки стан живлення чи нагріву має простояти незмінним, щоб про нього сповістити: миготіння не шумить. */
export const STATE_NOTICE_DEBOUNCE_MS = 45_000;
