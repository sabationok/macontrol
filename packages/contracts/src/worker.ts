// Протокол сервер ↔ воркер (JSON lines через stdin/stdout воркера).
// Воркер — маленький процес на чистому Swift, єдиний, хто звертається до macOS. Його запускає сервер.
// Напрямок один: сервер просить, воркер виконує і звітує. Рішень воркер не приймає, крім охорони сесій: сервер
// дає знімок (WorkerGuard), воркер сам стежить за часом, батареєю й нагрівом, перемикає сон і звітує подію.
import type { PowerSource, ProximityReport, ThermalLevel } from './index';

/** Стан дозволу macOS (TCC) воркера. Запит показується лише за `requestAccess`, тобто з кнопки «Надати…». */
export type PrivacyAccess = 'granted' | 'denied' | 'restricted' | 'notDetermined';

/** Дозволи macOS, які належать воркеру (MaControl Worker). */
export type PrivacyAccessKind = 'location' | 'bluetooth';

export const PRIVACY_ACCESS_KINDS: readonly PrivacyAccessKind[] = ['location', 'bluetooth'];

/** Системна частина стану Mac: те, що воркер читає з macOS. Сесій тут немає, вони належать серверу. */
export interface WorkerState {
  host: string;
  battery: number | null;
  power: PowerSource;
  thermal: ThermalLevel;
  lidClosed: boolean;
  /** Сон вимкнено через `pmset disablesleep` (ким завгодно). */
  sleepBlocked: boolean;
  /** null без дозволу геолокації (його дає власник воркеру, MaControl Worker) або без Wi-Fi. */
  ssid: string | null;
  /**
   * Чи поточна мережа дорога: хотспот iPhone, мобільний інтернет (`isExpensive`) або «Режим низького трафіку»
   * (`isConstrained`). null — ще невідомо або мережі немає. Немає у воркера до 0.6.0.
   */
  networkCostly?: boolean | null;
  /**
   * MAC роутера (шлюзу за замовчуванням), `aa:bb:cc:dd:ee:ff`: за ним сервер впізнає мережу, хоч би як звався Wi-Fi.
   * null — мережі немає або шлюз ще не в ARP. Немає у воркера до 0.10.0.
   */
  routerMac?: string | null;
  /** Гучність виходу 0…100; null — пристрій не дає її змінювати. */
  volume: number | null;
  muted: boolean;
  /** Яскравість вбудованого дисплея 0…100; null — його немає. */
  brightness: number | null;
  /** Секунди від останнього руху миші чи натискання клавіші. */
  idleSeconds: number;
  /** Дозволи, видані в системі (правила sudoers): `sleepControl`, `thermalRead`. */
  granted: string[];
  /** Дозволи macOS воркера: геолокація (назва Wi-Fi) і Bluetooth («Поруч»). Немає у воркера 0.1.0. */
  access?: Record<PrivacyAccessKind, PrivacyAccess>;
}

/** Примітиви, які воркер уміє виконати. */
export type WorkerAction =
  | 'lock'
  | 'displayOff'
  | 'volume'
  | 'mute'
  | 'brightness'
  /** `pmset -a disablesleep` через sudo (правило sudoers з install.sh): true — Mac не засинає навіть із закритою кришкою. */
  | 'sleepDisabled'
  /** Присипити Mac зараз. Не діє, поки сон вимкнено. */
  | 'sleepNow'
  /** Запустити скорочення з «Команд» з назвою `name` (`shortcuts run`). Скорочення створює власник; сервер вирішує, коли його запускати. */
  | 'shortcut'
  /** Видати або відкликати системний дозвіл `name`: воркер показує вікно пароля macOS і чекає відповіді власника. */
  | 'permissionGrant'
  | 'permissionRevoke'
  /**
   * Підтвердження власника: системне вікно Touch ID (або пароль Mac, коли Touch ID немає). `name` — чому питаємо,
   * macOS показує це у вікні. ok: false з `error: 'cancelled'` — власник відмовив. Яким діям потрібне, вирішує сервер.
   */
  | 'authenticate'
  /**
   * Сканувати Bluetooth для «Поруч»: `value` true / false, `name` — id вибраного пристрою ('' — не вибрано).
   * Поки ввімкнено, воркер раз на 2 с шле `proximity`. Без дозволу Bluetooth не сканує і запиту не показує.
   */
  | 'bluetoothScan'
  /**
   * Попросити дозвіл macOS `name` (PrivacyAccessKind): поки не визначено — системне вікно, після відмови — розділ
   * «Приватність і безпека». Лише з кнопки «Надати…» в аппці на Mac; сам воркер дозволів не питає.
   */
  | 'requestAccess'
  /**
   * Закрити програму (модуль «Памʼять», кнопка «Закрити…»): `name` — шлях до її `.app`, `value` — секунди. Спершу мʼяко,
   * як ⌘Q; якщо за `value` секунд не закрилась — примусово. `value` 0 — лише мʼяко, без примусового (налаштування
   * «Потім примусово» вимкнене). Сам воркер нічого не вирішує: що закривати і як, каже сервер.
   */
  | 'quitApp';

export const WORKER_ACTIONS: readonly WorkerAction[] = ['lock', 'displayOff', 'volume', 'mute', 'brightness', 'sleepDisabled', 'sleepNow', 'shortcut', 'permissionGrant', 'permissionRevoke', 'authenticate', 'bluetoothScan', 'requestAccess', 'quitApp'];

export interface WorkerRequest {
  id: string;
  action: WorkerAction;
  /** volume / brightness — 0…100, mute / sleepDisabled / bluetoothScan — boolean. */
  value?: number | boolean;
  /** permissionGrant / permissionRevoke — назва дозволу; authenticate — причина для вікна Touch ID; bluetoothScan — id пристрою; requestAccess — location | bluetooth; quitApp — шлях до `.app`. */
  name?: string;
}

export interface WorkerResult {
  id: string;
  ok: boolean;
  error?: string;
}

// MARK: охорона сесій

/** Рівень нагріву, з якого охорона спрацьовує: `serious` — сильний і критичний, `critical` — лише критичний. */
export type GuardThermal = 'serious' | 'critical';

/** Через скільки секунд бездіяльності гасити екран під час Awake. null — як у системі (не гасити самому). */
export interface WorkerDisplayOff {
  ac: number | null;
  battery: number | null;
}

/** Awake: до `until` сон вимкнено; на кінці воркер сам повертає сон (`disablesleep 0`). */
export interface WorkerAwakeGuard {
  /** ISO. */
  until: string;
  /** Повернути сон раніше, коли Mac на батареї і заряд ≤ стільки відсотків. null — не стежити. */
  batteryStop: number | null;
  /** Повернути сон раніше при такому нагріві. null — не стежити. */
  thermalStop: GuardThermal | null;
  /**
   * Гасити екран раз за період бездіяльності; ліміт за джерелом живлення. Не гасить, поки якась аппка тримає екран
   * (утримання PreventUserIdleDisplaySleep / NoDisplaySleepAssertion: відео, презентація, дзвінок).
   */
  displayOff: WorkerDisplayOff;
  /**
   * На батареї притемнювати вбудований дисплей за бездіяльності (той самий облік, що й `displayOff`: не, поки аппка
   * тримає екран — відео, презентація, дзвінок) і повертати яскравість на дію, від мережі чи на кінці Awake.
   * TODO(worker): воркер ще не читає це поле (apps/worker Guard/SessionGuard.swift).
   */
  dimOnBattery: boolean;
  /** Закрили кришку — заблокувати екран (Mac не засне і сам пароля не спитає). */
  lockOnLidClose: boolean;
  /** Відсоток, з якого на батареї попередити (`notice` batteryLow, раз до заряджання чи нової сесії); null — ні. */
  batteryWarn: number | null;
  /** Скорочення з «Команд», які запускає воркер. */
  shortcuts: WorkerShortcuts;
}

/** Назви скорочень власника (сервер — SHORTCUT). Нема скорочення чи збій — `notice` kind shortcut. */
export interface WorkerShortcuts {
  /** Нова сесія Awake (у попередньому знімку її не було; перезапуск не рахується). Воркер — єдиний власник. */
  start: string;
  /** Будь-який кінець Awake: свій (подія охорони) чи сервер прибрав його зі знімка. */
  stop: string;
  /** Кришку закрито під Awake: фокус «Сон». */
  focusOn: string;
  /** Кришку відкрито чи Awake скінчився: вимкнути фокус, якщо його ввімкнув воркер. */
  focusOff: string;
}

/** Sleeper: о `sleepAt` воркер сам присипляє Mac (спершу повертає сон, якщо його вимкнено). */
export interface WorkerSleeperGuard {
  /** ISO. */
  sleepAt: string;
  /** Приспати раніше, коли Mac на батареї і заряд ≤ стільки відсотків. null — ні. */
  earlyBattery: number | null;
  /** Приспати раніше при такому нагріві. null — ні. */
  earlyHeat: GuardThermal | null;
}

/**
 * Знімок охорони: сервер шле його на кожну зміну сесій чи їх налаштувань і після кожного `hello`. Воркер сам стежить
 * за часом, батареєю й нагрівом і сам перемикає сон; сесії, історія й Telegram лишаються на сервері.
 * `rev` росте з кожним знімком; подія воркера несе `rev` знімка, за яким він діяв.
 */
export interface WorkerGuard {
  rev: number;
  awake: WorkerAwakeGuard | null;
  sleeper: WorkerSleeperGuard | null;
}

export type GuardSession = 'awake' | 'sleeper';

/**
 * `timer` — кінець Awake за часом, `asleep` — Sleeper дійшов до `sleepAt`; `lowBattery` / `overheat` — раніше.
 * `emergencyStop` — власник зупинив воркер з терміналу (`mc-worker stop`): сон повернуто, Sleeper Mac не присипляє,
 * воркер виходить. Хто викликав — лише в журналі воркера (`~/Library/Logs/MaControl/worker.log`).
 */
export type GuardEndReason = 'timer' | 'lowBattery' | 'overheat' | 'asleep' | 'emergencyStop';

/** Що воркер зробив сам. Сервер лише записує це (історія, журнал, Telegram) і підтверджує `guardAck`. */
export interface GuardEvent {
  /** `rev` знімка, за яким воркер діяв. */
  rev: number;
  id: string;
  /** ISO. */
  at: string;
  session: GuardSession;
  event: 'ended';
  reason: GuardEndReason;
  battery: number | null;
  thermal: ThermalLevel;
  /** Сон повернуто (для Sleeper — якщо його треба було повертати). false — `error` каже чому. */
  ok: boolean;
  error?: string;
  /** Хто зупинив (reason `emergencyStop`): процес команди з терміналу, напр. «pid 123, parent zsh (100), user …». */
  by?: string;
}

/** Що воркер зробив чи помітив під час Awake, без кінця сесії. Сервер лише пише журнал і Telegram; без сервера — губиться. */
export type WorkerNoticeKind =
  /** Кришку закрито, екран заблоковано (`ok: false` — лише погашено). */
  | 'lidLock'
  /** Змінилось джерело живлення (`power`). */
  | 'power'
  /** Заряд на батареї впав до `batteryWarn`, але ще вище `batteryStop`. */
  | 'batteryLow'
  /** Змінився нагрів (`thermal`); на critical не шле — тоді охорона закриває Awake подією. */
  | 'thermal'
  /** Сон хтось повернув посеред Awake, воркер вимкнув його знову (`ok: false` — не вдалося, `error`). */
  | 'sleepBlock'
  /** Скорочення не запустилось (`name`, `error`). */
  | 'shortcut';

export interface WorkerNotice {
  /** ISO. */
  at: string;
  kind: WorkerNoticeKind;
  battery: number | null;
  power: PowerSource;
  thermal: ThermalLevel;
  /** Назва скорочення (kind shortcut). */
  name?: string;
  ok: boolean;
  error?: string;
}

export interface GuardAck {
  id: string;
}

export interface WorkerHello {
  version: string;
  pid: number;
  /** Знімок з кешу воркера (він охороняв і до розмови з сервером). Сервер однаково шле свій: його сховище головне. */
  guard: WorkerGuard | null;
  /** Події, яких сервер ще не підтвердив (напр. воркер діяв сам, поки сервера не було). */
  pending: GuardEvent[];
}

export type ServerToWorkerMessage =
  | { type: 'request'; data: WorkerRequest }
  | { type: 'guard'; data: WorkerGuard }
  | { type: 'guardAck'; data: GuardAck };

export type WorkerToServerMessage =
  /** Перший рядок після старту. */
  | { type: 'hello'; data: WorkerHello }
  /** Воркер сам завершив сесію за знімком охорони. Шле знову в `hello.pending`, доки сервер не підтвердить. */
  | { type: 'guardEvent'; data: GuardEvent }
  /** Дія чи спостереження воркера під час Awake (WorkerNoticeKind). Без підтвердження і кешу. */
  | { type: 'notice'; data: WorkerNotice }
  /** Раз на кілька секунд і одразу після кожної виконаної дії. */
  | { type: 'state'; data: WorkerState }
  | { type: 'result'; data: WorkerResult }
  /** Bluetooth-пристрої поруч, раз на 2 с, поки ввімкнено `bluetoothScan`. Рішення блокувати — за сервером. */
  | { type: 'proximity'; data: ProximityReport }
  /** Памʼять Mac (модуль «Памʼять»), одразу після `hello` і далі раз на `MEMORY_REPORT_INTERVAL_MS`. Лише факти. */
  | { type: 'memory'; data: MemoryReport }
  /** Трафік процесів (модуль «Трафік»), одразу після `hello` і далі раз на `TRAFFIC_REPORT_INTERVAL_MS`. */
  | { type: 'traffic'; data: TrafficReport }
  /** Процесор: весь Mac, частини MaControl і програми, раз на `CPU_REPORT_INTERVAL_MS` (перший — через стільки ж). */
  | { type: 'cpu'; data: CpuReport };

/** Як часто воркер шле `memory`. Сервер вважає звіт застарілим, якщо нового немає втричі довше. */
export const MEMORY_REPORT_INTERVAL_MS = 15_000;

/** Тиск на памʼять, як його дає macOS (`kern.memorystatus_vm_pressure_level` 1 / 2 / 4). */
export type MemoryReportPressure = 'normal' | 'warning' | 'critical';

/** Програма разом з усіма своїми процесами (усе з одного `.app`) або окремий процес поза програмами. */
export interface MemoryReportApp {
  /** Назва програми (`CFBundleName`) або імʼя процесу. */
  title: string;
  /** Шлях до зовнішнього `.app`; null — процес поза програмою. */
  bundlePath: string | null;
  /** Сума RSS усіх процесів, байти. */
  bytes: number;
  processes: number;
  /**
   * Процеси програми групами, за спаданням `bytes`, не більше 8 і «Інші». node / bun / deno — за проєктом (робоча папка
   * → корінь репозиторію, «Без проєкту»), решта — за назвою виконуваного файлу. Старий воркер полів не шле.
   */
  groups?: MemoryReportGroup[];
}

/** Група процесів програми для її сторінки. */
export interface MemoryReportGroup {
  title: string;
  bytes: number;
  processes: number;
  /** Найбільший процес групи: для node — скрипт («next», «nest»), для решти — назва файлу. */
  largest?: { title: string; bytes: number };
  /** Найбільші процеси групи (до 40), за спаданням `bytes`. Воркер до 0.9 не шле. */
  members?: MemoryReportProcess[];
}

/**
 * Процес групи. Процеси, які Claude Code запускає напряму (stdio MCP-сервери сесій), воркер збирає в групу
 * «MCP-сервери», а не в проєкт, з якого їх запущено.
 */
export interface MemoryReportProcess {
  /** Для node — скрипт («pnpm», «vite», «nest»), для решти — назва файлу. */
  name: string;
  /** Аргументи після скрипта: шляхи лише назвою файлу, без `ключ=значення` і схожого на токени, до пʼяти. */
  args: string;
  /** Папка відносно кореня проєкту (`apps/api`, `.`); лише для node / bun / deno у проєкті. */
  folder?: string;
  bytes: number;
  /** Unix-час старту, секунди. */
  startedAt?: number;
}

/** Замір памʼяті. Байти. Що з цього тривога і коли попереджати, вирішує сервер. */
export interface MemoryReport {
  pressure: MemoryReportPressure;
  /** `hw.memsize`. */
  totalBytes: number;
  /** Як «Використано памʼяті» в Моніторі активності: app + wired + compressed (`vm_stat`). */
  usedBytes: number;
  compressedBytes: number;
  /** `vm.swapusage`; total 0 — своп ще не виділено. */
  swapUsedBytes: number;
  swapTotalBytes: number;
  /** Найбільші за `bytes`, за спаданням, не більше 10. */
  apps: MemoryReportApp[];
}

/** Як часто воркер шле `traffic`. Сам замір (`nettop`) триває близько пʼяти секунд. */
export const TRAFFIC_REPORT_INTERVAL_MS = 30_000;

/**
 * Звіт лічильника трафіку: накопичені байти кожного процесу від його старту (як у `nettop -P -x -J bytes_in,bytes_out`).
 * Дельти між звітами рахує сервер, тож пропущений звіт нічого не губить.
 */
export interface TrafficReport {
  at: string;
  processes: TrafficProcessSample[];
}

export interface TrafficProcessSample {
  pid: number;
  /** Назва для людини: програма (`Google Chrome`), інакше імʼя процесу. Ключ статистики. */
  name: string;
  bytesIn: number;
  bytesOut: number;
  /** Коли процес стартував (ISO); null — воркер не може прочитати (процес root). */
  startedAt?: string | null;
}

/** Як часто воркер шле `cpu`. Відсоток рахується між двома замірами, тож перший звіт — через цей проміжок. */
export const CPU_REPORT_INTERVAL_MS = 10_000;

/** Програма (усе з одного `.app`) або процес поза програмами за часом процесора. */
export interface CpuReportApp {
  title: string;
  /** Шлях до зовнішнього `.app`; null — процес поза програмою. */
  bundlePath: string | null;
  /** % одного ядра за проміжок, як у Моніторі активності (може бути більше 100). */
  cpu: number;
  processes: number;
}

/** Частини MaControl, % одного ядра. Аппка — процеси Mac-аппки, крім сервера й воркера в її бандлі. */
export interface CpuReportMacontrol {
  server: number;
  worker: number;
  app: number;
}

/** Замір процесора за проміжок між двома звітами. Процеси root воркер не бачить: вони лише в `total`. */
export interface CpuReport {
  /** Зайнято всього Mac, % усіх ядер разом (0–100). */
  total: number;
  cores: number;
  macontrol: CpuReportMacontrol;
  /** Найбільші за `cpu`, за спаданням, не більше 10. */
  apps: CpuReportApp[];
}
