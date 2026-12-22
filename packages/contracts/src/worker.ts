// Протокол сервер ↔ воркер (JSON lines через stdin/stdout воркера).
// Воркер — маленький процес на чистому Swift, єдиний, хто звертається до macOS. Його запускає сервер.
// Awake і Sleeper вирішують, коли діяти. Guard виконує задекларовані зміни та повертає defaults.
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

export const WORKER_ACTIONS: readonly WorkerAction[] = ['lock', 'displayOff', 'volume', 'mute', 'brightness', 'sleepNow', 'shortcut', 'permissionGrant', 'permissionRevoke', 'authenticate', 'bluetoothScan', 'requestAccess', 'quitApp'];

export interface WorkerRequest {
  id: string;
  action: WorkerAction;
  /** volume / brightness — 0…100, mute  / bluetoothScan — boolean. */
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
   * TODO(worker): воркер ще не читає це поле.
   */
  dimOnBattery: boolean;
  /** Закрили кришку — заблокувати екран (Mac не засне і сам пароля не спитає). */
  lockOnLidClose: boolean;
  /** Закрили кришку — поставити на паузу те, що відтворюється (Now Playing). Після відкриття само не продовжує. */
  pauseOnLidClose: boolean;
  /** Відсоток, з якого на батареї попередити (`notice` batteryLow, раз до заряджання чи нової сесії); null — ні. */
  batteryWarn: number | null;
}

/** Примітиви Guard. Аргументи перевіряє виконавець перед запуском. */
export type GuardPrimitive =
  | 'pmset.disablesleep'
  | 'shortcut.run'
  | 'display.off'
  | 'screen.lock'
  | 'sleep.schedule'
  | 'sleep.cancel'
  | 'volume.set'
  /** Пауза для того, що відтворюється зараз (Now Playing): Music, Spotify, вкладка браузера, відеоплеєр. */
  | 'media.pause'
  /** Повертає гучність, яку Guard запам'ятав перед `up` цієї зміни. */
  | 'volume.restore';

export interface GuardCommand {
  run: GuardPrimitive;
  args?: string[];
}

export interface GuardChange {
  key: string;
  title: string;
  up: GuardCommand[];
  down: GuardCommand[];
  /** Повний ключ налаштування модуля, у хвилинах. */
  timeout?: string;
}

export interface GuardSnapshot {
  changes: GuardChange[];
  timeout: number;
  timeouts: Record<string, number>;
}

export interface GuardLeaseRef {
  key: string;
  lease: string;
}

export interface GuardApply extends GuardLeaseRef {
  id: string;
  until?: string;
  /** Повторити up для чинної оренди, не продовжуючи її. */
  reapply?: boolean;
  /** Перенести чинну зміну до нової оренди, коли up/down лишилися тими самими. */
  transfer?: boolean;
  completion?: GuardEvent;
  /** Дія одноразова. Повтор того самого lease не запускає up вдруге. */
  once?: boolean;
  /** Дія дозволена, поки інша оренда цього модуля чинна. */
  requires?: GuardLeaseRef;
  /** Повернути зміну разом з орендою, зазначеною в requires. */
  follow?: boolean;
  /** Явний release дозволяє ще раз застосувати цей самий toggle. */
  reusable?: boolean;
  /** Перевизначення команди уперед і назад для стишування Sleeper. */
  volume?: { up: number; down: number };
}

export interface GuardRelease extends GuardLeaseRef {
  id: string;
  completion?: GuardEvent;
  /** Повернути зміну через стільки секунд, якщо оренда не скінчиться раніше. */
  afterSeconds?: number;
}

export interface GuardChangeEvent extends GuardLeaseRef {
  id: string;
  at: string;
  title: string;
  event: 'applied' | 'released' | 'failed' | 'reapplied' | 'restored';
  reason: 'apply' | 'release' | 'timeout' | 'until' | 'emergencyStop' | 'recovery' | 'reconcile';
  ok: boolean;
  error?: string;
}

export interface GuardLeaseState extends GuardLeaseRef {
  lastPing: string;
  until?: string;
}

/** Параметри рішення про кінець сесії. У Guard їх немає. */
export interface WorkerSleeperGuard {
  sleepAt: string;
  earlyBattery: number | null;
  earlyHeat: GuardThermal | null;
  fadeSound: boolean;
}

/** Конфіг плагінів Awake та Sleeper. rev позначає один запуск чи продовження. */
export interface WorkerSessions {
  rev: number;
  awake: (WorkerAwakeGuard & { rev: number }) | null;
  sleeper: (WorkerSleeperGuard & { rev: number }) | null;
}

export type GuardSession = 'awake' | 'sleeper';

/**
 * `timer` — кінець Awake за часом, `asleep` — Sleeper дійшов до `sleepAt`; `lowBattery` / `overheat` — раніше.
 * `emergencyStop` — власник зупинив воркер з терміналу (`mc-worker stop`): сон повернуто, Sleeper Mac не присипляє,
 * воркер виходить. Хто викликав — лише в журналі воркера (`~/Library/Logs/MaControl/worker.log`).
 */
export type GuardEndReason = 'timer' | 'lowBattery' | 'overheat' | 'asleep' | 'emergencyStop' | 'interrupted';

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
  /** Кришку закрито, відтворення поставлено на паузу (`ok: false`, `error` — не вдалося). */
  | 'lidPause'
  /** Змінилось джерело живлення (`power`). */
  | 'power'
  /** Заряд на батареї впав до `batteryWarn`, але ще вище `batteryStop`. */
  | 'batteryLow'
  /** Змінився нагрів (`thermal`); на critical не шле — тоді охорона закриває Awake подією. */
  | 'thermal'
  /** Сон хтось повернув посеред Awake, воркер вимкнув його знову (`ok: false` — не вдалося, `error`). */
  | 'sleepBlock'
  /** Скорочення не запустилось (`name`, `error`). */
  | 'shortcut'
  /** Таймер Sleeper не взято охороною (`ok: false`, `error`): сервер закриває сесію. */
  | 'sleeperArm';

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
  /** Події старого воркера, яких сервер ще не підтвердив. Окремий guard повторює їх через `guardEvent`. */
  pending: GuardEvent[];
}

/** What the guard reads from the system (null: cannot be read). Shortcuts, display off, lock and scheduled sleep have no read. */
export interface GuardSystemReading {
  sleepBlocked: boolean | null;
  volume: number | null;
}

export interface GuardState {
  guard: GuardSnapshot | null;
  leases: GuardLeaseState[];
  /** The reading after the guard's own reconcile. Absent from a guard older than the restart reconcile. */
  system?: GuardSystemReading | null;
}

export interface PluginHello {
  id: string;
  version: string;
  protocol: number;
  lifetime: 'worker' | 'detached';
}

/** Local JSON lines over plugins/guard.sock. */
export interface GuardPluginHello extends PluginHello, GuardState, Pick<WorkerHello, 'pending'> {
  id: 'guard';
  lifetime: 'detached';
  pendingChanges: GuardChangeEvent[];
}

export type GuardLeaseMessage =
  | { type: 'guard.apply'; data: GuardApply }
  | { type: 'guard.release'; data: GuardRelease }
  | { type: 'guard.ping'; data: Record<string, never> };

export type WorkerToGuardPluginMessage =
  | { type: 'hello'; data: Record<string, never> }
  | { type: 'guard.snapshot'; data: GuardSnapshot }
  | GuardLeaseMessage
  | { type: 'guardAck'; data: GuardAck }
  | { type: 'guard.stop'; data: Record<string, never> };

/** A waiting successor requests release of the cache ownership lock. */
export type GuardPluginHandoverMessage =
  | { type: 'guard.handover'; data: Pick<PluginHello, 'version'> }
  | { type: 'guard.adopted'; data: Record<string, never> };

export type GuardPluginToWorkerMessage =
  | { type: 'hello'; data: GuardPluginHello }
  | { type: 'guardEvent'; data: GuardEvent }
  | { type: 'guard.change'; data: GuardChangeEvent }
  | { type: 'guard.leases'; data: { leases: GuardLeaseState[] } }
  | { type: 'notice'; data: WorkerNotice }
  | { type: 'result'; data: WorkerResult }
  | { type: 'guard.stopped'; data: { ok: boolean } };

export interface PluginConfig {
  id: string;
  enabled: boolean;
  config: Record<string, unknown>;
}

export interface PluginStatus {
  id: string;
  state: 'running' | 'stopped' | 'crashed';
  version: string | null;
  error?: string;
}

export interface PluginError {
  id: string;
  error: string;
}

/** memory.plan. Watch entries match a title, bundle path, or bundle identifier. */
export interface MemoryPlan extends Record<string, unknown> {
  fastMs: number;
  fullMs: number;
  watch: string[];
  /** A new request ID asks for an immediate full sample with a top-five snapshot. */
  spike?: string;
}

export type ServerToWorkerMessage =
  | { type: 'request'; data: WorkerRequest }
  | { type: 'guard.snapshot'; data: GuardSnapshot }
  | GuardLeaseMessage
  | { type: 'guardAck'; data: GuardAck }
  | { type: 'plugin.config'; data: PluginConfig };

export type WorkerToServerMessage =
  /** Перший рядок після старту. */
  | { type: 'hello'; data: WorkerHello }
  /** Охорона підключилася. Непідтверджені події передаються перед її знімком. */
  | { type: 'guard.state'; data: GuardState }
  /** Воркер сам завершив сесію за знімком охорони. Повторює після підключення, доки сервер не підтвердить. */
  | { type: 'guardEvent'; data: GuardEvent }
  | { type: 'guard.change'; data: GuardChangeEvent }
  | { type: 'guard.leases'; data: { leases: GuardLeaseState[] } }
  /** Дія чи спостереження воркера під час Awake (WorkerNoticeKind). Без підтвердження і кешу. */
  | { type: 'notice'; data: WorkerNotice }
  /** Раз на кілька секунд і одразу після кожної виконаної дії. */
  | { type: 'state'; data: WorkerState }
  | { type: 'result'; data: WorkerResult }
  /** Bluetooth-пристрої поруч, раз на 2 с, поки ввімкнено `bluetoothScan`. Рішення блокувати — за сервером. */
  | { type: 'proximity'; data: ProximityReport }
  /** Памʼять Mac (модуль «Памʼять»), одразу після старту плагіна й далі за memory.plan. Лише факти. */
  | { type: 'memory'; data: MemoryReport }
  | { type: 'memory.fast'; data: MemoryFastReport }
  | { type: 'plugin.status'; data: PluginStatus }
  | { type: 'plugin.error'; data: PluginError }
  /** Трафік процесів (модуль «Трафік»), одразу після `hello` і далі раз на `TRAFFIC_REPORT_INTERVAL_MS`. */
  | { type: 'traffic'; data: TrafficReport }
  /** Процесор: весь Mac, частини MaControl і програми, раз на `CPU_REPORT_INTERVAL_MS` (перший — через стільки ж). */
  | { type: 'cpu'; data: CpuReport };

/** Звичайний інтервал повних звітів памʼяті. */
export const MEMORY_REPORT_INTERVAL_MS = 15_000;

/** Тиск на памʼять, як його дає macOS (`kern.memorystatus_vm_pressure_level` 1 / 2 / 4). */
export type MemoryReportPressure = 'normal' | 'warning' | 'critical';

/** Програма разом з усіма своїми процесами (усе з одного `.app`) або окремий процес поза програмами. */
export interface MemoryReportApp {
  /** Назва програми (`CFBundleName`) або імʼя процесу. */
  title: string;
  /** Шлях до зовнішнього `.app`; null — процес поза програмою. */
  bundlePath: string | null;
  /**
   * Шлях програми: `.app`, а для процесу поза програмою — виконуваний файл його найбільшого процесу. Старий воркер
   * поля не шле; null — шлях не знайдено.
   */
  path?: string | null;
  /** Сума `phys_footprint` усіх процесів, байти. */
  bytes: number;
  processes: number;
  /**
   * % одного ядра від попереднього повного скану, як у Моніторі активності (може бути більше 100). Немає на першому
   * скані та у старих воркерів.
   */
  cpu?: number | null;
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
  /**
   * % одного ядра від попереднього повного скану, як у Моніторі активності (може бути більше 100). Немає на першому
   * скані та у старих воркерів.
   */
  cpu?: number | null;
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
  /**
   * % одного ядра від попереднього повного скану, як у Моніторі активності (може бути більше 100). Немає на першому
   * скані та у старих воркерів.
   */
  cpu?: number | null;
  /** Unix-час старту, секунди. */
  startedAt?: number;
}

/** Замір памʼяті. Байти. Що з цього тривога і коли попереджати, вирішує сервер. */
export interface MemoryFastReport {
  /** ISO UTC перед скануванням, спільний для memory.fast і memory. */
  sampledAt?: string;
  /** Імена відсутніх показників через помилку читання. */
  unavailable?: string[];
  /** Файлові сторінки (external). */
  cachedBytes?: number;
  freeBytes?: number;
  wiredBytes?: number;
  /** Накопичені лічильники у сторінках від запуску системи. */
  pageouts?: number;
  swapouts?: number;
  pageSizeBytes?: number;
  /** kern.memorystatus_level */
  availablePercent?: number;
  pressure?: MemoryReportPressure;
  /** `hw.memsize`. */
  totalBytes?: number;
  /** Як «Використано памʼяті» в Моніторі активності: app + wired + compressed (`vm_stat`). */
  usedBytes?: number;
  compressedBytes?: number;
  /** `vm.swapusage`; total 0 — своп ще не виділено. */
  swapUsedBytes?: number;
  swapTotalBytes?: number;
  /** Footprint in bytes for each watch entry. PIDs are refreshed on full samples. */
  watch?: Record<string, number>;
}

export interface MemoryReport extends MemoryFastReport {
  /** Snapshot of the five largest apps when the server requested a spike sample. */
  spike?: { id: string; apps: MemoryReportApp[] };
  /** Усі програми, за спаданням `bytes`; процеси групами (`groups`) — лише для перших 20. */
  apps: MemoryReportApp[];
}

/** Як часто воркер шле `traffic`. Сам замір (`nettop`) триває близько пʼяти секунд. */
export const TRAFFIC_REPORT_INTERVAL_MS = 30_000;

/**
 * Звіт лічильника трафіку: накопичені байти кожного процесу від його старту та лічильники його сокетів.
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
  /** Лічильники сокетів процесу. У звітах старих воркерів поле відсутнє. */
  sockets?: TrafficSocketSample[];
}

/** Зона трафіку: усередині Mac, локальна мережа або інтернет. */
export type TrafficZone = 'mac' | 'lan' | 'internet';

export interface TrafficSocketSample {
  /** Ключ сокета з nettop: протокол і пара кінцевих адрес з портами. */
  key: string;
  /** Зона за віддаленою адресою, а для незʼєднаного сокета — за локальною. */
  zone: TrafficZone;
  /** Накопичені вхідні байти сокета. */
  bytesIn: number;
  /** Накопичені вихідні байти сокета. */
  bytesOut: number;
}

/** Як часто воркер шле `cpu`. Відсоток рахується між двома замірами, тож перший звіт — через цей проміжок. */
export const CPU_REPORT_INTERVAL_MS = 10_000;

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
}
