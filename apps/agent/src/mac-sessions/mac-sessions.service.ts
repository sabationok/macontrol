import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { type Subscription } from 'rxjs';
import { POWER_DB_SUFFIX, type GuardChangeEvent, type GuardEvent, type GuardState, type SessionSource, type SettingValue, type WorkerNotice, type WorkerState } from '@macontrol/contracts';
import { formatHhmm } from '../common/format-hhmm';
import { AGENT_CONFIG, AgentConfig } from '../config/agent-config';
import { MacBridgeService, type ServerCommand } from '../mac-bridge/services/mac-bridge.service';
import { MacWorkerService } from '../mac-worker/mac-worker.service';
import { MacPermissionsService } from '../mac-permissions/mac-permissions.service';
import { powerSourceOf, type PowerSourceKey } from '../modules/helpers/setting-power';
import { ModulesService } from '../modules/modules.service';
import type { ModuleSessionView, ModuleSessionsPort, SessionOverrideWrite } from '../modules/types/module-sessions-port';
import type { ModuleSource } from '../modules/types/module-source';
import { SettingsService } from '../settings/settings.service';
import { ModuleEventsService } from '../common/events/module-events.service';
import { ModuleNotifyEvent } from '../common/events/module-notify.event';
import {
  AWAKE_DEFAULT_DURATION,
  AWAKE_DRAFT_KEY,
  AWAKE_MODULE,
  AWAKE_SESSION_KEY,
  BATTERY_STOP_DEFAULT,
  BATTERY_WARN_DEFAULT,
  GUARD_SEEN_LIMIT,
  STATE_NOTICE_DEBOUNCE_MS,
  GUARD_SETTING_KEYS,
  MAC_SESSIONS_STORE,
  PLAN_SETTING_KEYS,
  SESSION_RUNNING_REFUSAL,
  SLEEP_MODULE,
  SLEEPER_DRAFT_KEY,
  SLEEPER_SESSION_KEY,
  STOP_REASON,
} from './constants/mac-sessions';
import { buildWorkerSessions } from './helpers/build-worker-sessions';
import { GUARD_MODULE } from '../guard/constants/guard-settings';
import { GuardSeenEventsService } from '../guard/services/guard-seen-events.service';
import { AWAKE_CHANGES } from '../modules/awake/constants/awake-guard-changes';
import { SLEEP_CHANGES } from '../modules/sleep/constants/sleep-guard-changes';
import { durationSeconds } from './helpers/duration-seconds';
import { guardReasonText } from './helpers/guard-reason-text';
import { nextOccurrence } from './helpers/next-occurrence';
import { EndAtSessionDto } from './dto/end-at-session.dto';
import { ExtendSessionDto } from './dto/extend-session.dto';
import type { AwakeSession, SessionCommon, SessionOverrides, SleepRestoreResult, SleeperSession, StateNoticeEntry } from './types/mac-session.types';

/** Сесія скрипта `awake` з термінала: її сон сервер не чіпає. */
const SCRIPT_PID_FILE = join(homedir(), '.config/awake/session.pid');

/**
 * Сесії Awake і Sleeper на сервері (лише режим standalone; зі старим транспортом їх веде аппка).
 * Сервер володіє даними: сесії, налаштування, історія, Telegram; починає і зупиняє сесії лише за командами і вирішує,
 * що одна сесія закриває іншу. Конфіги Awake та Sleeper йдуть їхнім плагінам, які стежать за ходом сесій.
 * Зміни macOS виконує Guard за деклараціями з маніфестів. Події плагінів сервер записує в історію і Telegram.
 * Назовні сесії йдуть тими самими потоками моста, що й від аппки: стан, `sessions$`, `sleepTimers$`, `logs$`.
 * Пауза знімає сесію зі знімка охорони (сон повертається, Mac поводиться як без MaControl), але зберігає залишок часу
 * і перевизначення; «Продовжити» повертає її з рештою часу. Перевизначення налаштувань для сесії (акордеон
 * «Розширені налаштування») сервер приймає без сесії (чернетка наступної) і на паузі, але не поки сесія йде.
 */
@Injectable()
export class MacSessionsService implements OnModuleInit, OnModuleDestroy, ModuleSessionsPort {
  readonly modules = [AWAKE_MODULE, SLEEP_MODULE] as const;
  private readonly _logger = new Logger(MacSessionsService.name);
  private readonly _subscriptions: Subscription[] = [];
  private _awake: AwakeSession | null = null;
  private _sleeper: SleeperSession | null = null;
  /** Перевизначення наступної сесії за модулем: на старті переходять у сесію. */
  private readonly _drafts = new Map<string, SessionOverrides>();
  /** Останній стан воркера: заряд і живлення для журналу й Telegram. Переходи бачить сам воркер. */
  private _last: WorkerState | null = null;
  private _restored: boolean = false;
  private _guardReady: boolean = false;
  /** `rev` останнього знімка охорони. Від часу, тож росте й через перезапуски сервера. */
  private _guardRev = 0;
  private _commands = Promise.resolve();
  /** Сповіщення про стан (живлення, нагрів): що чекає 45 с і що сказали востаннє, за ключем виду. */
  private readonly _stateNotices = new Map<string, StateNoticeEntry>();

  private _serial(action: () => void | Promise<void>): Promise<void> {
    this._commands = this._commands.then(action).catch((error: unknown) => this._logger.error(error));
    return this._commands;
  }

  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _bridge: MacBridgeService,
    private readonly _worker: MacWorkerService,
    private readonly _settings: SettingsService,
    private readonly _permissions: MacPermissionsService,
    private readonly _modules: ModulesService,
    private readonly _events: ModuleEventsService,
    private readonly _guardSeen: GuardSeenEventsService,
  ) {}

  onModuleInit() {
    if (!this._config.standalone) return;
    this._awake = this._load<AwakeSession>(AWAKE_SESSION_KEY);
    this._sleeper = this._load<SleeperSession>(SLEEPER_SESSION_KEY);
    this._drafts.set(AWAKE_MODULE, this._load<SessionOverrides>(AWAKE_DRAFT_KEY) ?? {});
    this._drafts.set(SLEEP_MODULE, this._load<SessionOverrides>(SLEEPER_DRAFT_KEY) ?? {});
    this._guardRev = Math.max(this._awake?.guardRev ?? 0, this._sleeper?.guardRev ?? 0);
    this._publish();
    this._subscriptions.push(
      this._bridge.serverCommands$.subscribe((request) => void this._serial(() => this._handle(request))),
      this._worker.state$.subscribe((state) => void this._onState(state)),
      this._worker.started$.subscribe((hello) => {
        this._guardReady = false;
        for (const event of hello.pending) void this._serial(() => this._onGuardEvent(event));
      }),
      this._worker.guardState$.subscribe((state) => void this._serial(() => this._onGuardReady(state))),
      this._worker.guardEvents$.subscribe((event) => void this._serial(() => this._onGuardEvent(event))),
      this._worker.guardChanges$.subscribe((event) => void this._serial(() => this._onGuardChange(event))),
      this._worker.notices$.subscribe((notice) => void this._serial(() => this._onNotice(notice))),
      this._modules.settingChanged$.subscribe(({ module, key }) => {
        if (!this._guardReady) return;
        const snapshot = this._modules.guardSnapshot();
        const timeoutChanged = module === GUARD_MODULE && key === 'timeout';
        if (timeoutChanged || snapshot.changes.some((change) => change.timeout === `${module}.${key}`)) this._worker.sendGuard(snapshot);
        if (GUARD_SETTING_KEYS.includes(`${module}.${key}`)) this._sendSessions();
      }),
    );
  }

  onModuleDestroy() {
    this._subscriptions.forEach((subscription) => subscription.unsubscribe());
    this._stateNotices.forEach((notice) => notice.timer && clearTimeout(notice.timer));
  }

  // MARK: команди

  private async _handle({ command, source }: ServerCommand) {
    switch (command.action) {
      case 'start':
        return this._startAwake(command.duration ?? this._defaultDuration(), source);
      case 'stop':
        return this._stopAwake(STOP_REASON.manual, source);
      case 'sleepTimer':
        return this._startSleeper(typeof command.value === 'number' ? command.value : 0, source);
      case 'setting':
        // Налаштування сервер читає в себе; дією є лише аварійне повернення сну.
        if (command.key === 'awake.restoreSleep') await this._restoreSleep('вручну');
        return;
    }
  }

  /** Тривалість «Старту» без явної: значення `duration` (хвилини) для поточного джерела живлення. */
  private _defaultDuration(): string {
    const minutes = this._effective(AWAKE_MODULE, 'duration', powerSourceOf(this._last));
    return typeof minutes === 'number' && minutes > 0 ? `${minutes}m` : AWAKE_DEFAULT_DURATION;
  }

  // MARK: Awake

  private async _startAwake(duration: string, source: SessionSource) {
    const seconds = durationSeconds(duration);
    if (seconds === null) return this._log(`Awake: незрозуміла тривалість «${duration}»`);
    if (!this._permissions.allowed('awake', 'sleepControl')) return this._log('Керування сном вимкнено для модуля Awake або не видано дозвіл');
    // Одна сесія за раз: Awake закриває Sleeper.
    this._endSleeper(STOP_REASON.awake, source, false);
    const now = new Date();
    const previous = this._awake;
    const session: AwakeSession = {
      startedAt: now.toISOString(),
      until: new Date(now.getTime() + seconds * 1000).toISOString(),
      duration,
      source,
      guardRev: this._nextGuardRev(),
      // Перезапуск лишає перевизначення сесії; нова сесія бере чернетку.
      overrides: previous?.overrides ?? this._takeDraft(AWAKE_MODULE),
      pausedAt: null,
      remainingSeconds: null,
    };
    // Сон бере плагін Awake за планом сесії; не вийшло — він повідомляє (sleepBlock, ok: false), і сесія закривається.
    this._awake = session;
    this._save(AWAKE_SESSION_KEY, session);
    const battery = this._last?.battery ?? null;
    const fields = { until: formatHhmm(session.until) ?? '—', duration, ...this._powerFields() };
    // Сесія вже йшла: новий час рахується з нуля, сон не вмикається й не вимикається.
    const event = previous ? 'restart' : 'start';
    const title = previous ? '🔁 Сесію перезапущено' : '☕️ Сон заблоковано';
    this._log(`${title} (${fieldsText({ event, ...fields })})`);
    this._bridge.sessions$.next({ event, at: session.startedAt, source, duration, battery });
    this._events.notify(new ModuleNotifyEvent({ source: 'awake', type: previous ? 'restart' : 'start', title, fields }));
    this._publish();
  }

  /** `restored` — що воркер сказав про повернення сну (подія охорони); сам сон повертає плагін Awake, коли сесії немає в плані. */
  private async _stopAwake(reason: string, source: SessionSource, restored: SleepRestoreResult | null = null) {
    const session = this._awake;
    if (!session) return;
    this._awake = null;
    this._save(AWAKE_SESSION_KEY, null);
    // Знімок без Awake — до запиту на сон: інакше воркер між ними побачить сон увімкненим і вимкне його знову.
    this._sendSessions();
    if (restored && !restored.ok) this._log(`Сон не повернуто: ${this._sleepError(restored.error)}`);
    const title = '😴 Сон повернуто';
    const fields = { reason, ...this._powerFields() };
    this._log(`${title} (${fieldsText({ event: 'stop', ...fields })})`);
    this._bridge.sessions$.next({ event: 'stop', at: new Date().toISOString(), source, battery: this._last?.battery ?? null, reason });
    this._events.notify(new ModuleNotifyEvent({ source: 'awake', type: 'stop', title, fields }));
    this._publish();
  }

  /** Сон лишився вимкненим без сесії (збій, вимкнення живлення) або власник натиснув «Повернути сон». */
  private async _restoreSleep(reason: string) {
    if (this._awake) return this._stopAwake(reason, 'mac');
    const result = await this._worker.applyGuard({ key: AWAKE_CHANGES.restoreSleep.key, lease: String(this._nextGuardRev()), once: true });
    this._log(result.ok ? `🛌 Сон повернуто (${fieldsText({ event: 'off', reason })})` : `Сон не повернуто: ${this._sleepError(result.error)}`);
  }

  // MARK: Sleeper

  private async _startSleeper(minutes: number, source: SessionSource) {
    if (minutes <= 0) return this._endSleeper(STOP_REASON.cancelled, source, false);
    const overrides = this._sleeper?.overrides ?? this._takeDraft(SLEEP_MODULE);
    this._endSleeper(STOP_REASON.restart, source, true);
    // Сесія Awake тримає сон вимкненим, тож її спершу закриваємо.
    await this._stopAwake(STOP_REASON.sleeper, source);
    const now = new Date();
    const session: SleeperSession = {
      startedAt: now.toISOString(),
      sleepAt: new Date(now.getTime() + minutes * 60_000).toISOString(),
      minutes,
      source,
      guardRev: this._nextGuardRev(),
      overrides,
      pausedAt: null,
      remainingSeconds: null,
    };
    // Таймер бере плагін Sleeper; не вийшло — повідомляє (sleeperArm), і сесія закривається.
    this._sleeper = session;
    this._save(SLEEPER_SESSION_KEY, session);
    const until = formatHhmm(session.sleepAt) ?? '—';
    this._log(`🌙 Sleeper: засне о ${until} (${fieldsText({ event: 'sleep.start', until, minutes })})`);
    this._emitSleeper('start', session, source, null, false);
    this._publish();
  }

  /** `silent` — в історію, але без Telegram (перезапуск таймера). */
  private _endSleeper(reason: string, source: SessionSource, silent: boolean) {
    const session = this._sleeper;
    if (!session) return;
    this._sleeper = null;
    this._save(SLEEPER_SESSION_KEY, null);
    const title = reason === STOP_REASON.asleep ? '💤 Sleeper: засинаю' : '🌙 Sleeper завершено';
    this._log(`${title} (${fieldsText({ event: 'sleep.stop', reason, minutes: session.minutes })})`);
    this._emitSleeper('stop', session, source, reason, silent);
    this._publish();
  }

  private _emitSleeper(event: 'start' | 'stop', session: SleeperSession, source: SessionSource, reason: string | null, silent: boolean) {
    this._bridge.sleepTimers$.next({
      event,
      at: new Date().toISOString(),
      startedAt: session.startedAt,
      sleepAt: session.sleepAt,
      minutes: session.minutes,
      source,
      reason,
      silent,
    });
  }

  // MARK: пауза

  /** Пауза: сесія лишає знімок охорони (воркер повертає сон, не гасить екран, не блокує кришку), час стоїть. */
  pause(module: string, source: ModuleSource) {
    return this._serial(() => this._pause(module, source));
  }

  private async _pause(module: string, source: ModuleSource) {
    const session = this._sessionOf(module);
    if (!session || isPaused(session)) return;
    const now = new Date();
    session.remainingSeconds = Math.max(0, Math.round((Date.parse(sessionEnd(session)) - now.getTime()) / 1000));
    session.pausedAt = now.toISOString();
    // Подія воркера за старим знімком (таймер, батарея) стосується сесії до паузи: її пропускаємо.
    session.guardRev = this._nextGuardRev();
    this._saveSession(module);
    // Знімок без сесії — до запиту на сон, як у стопі: інакше воркер між ними вимкне сон знову.
    this._sendSessions();
    this._log(`⏸ ${moduleTitle(module)}: пауза (${fieldsText({ event: `${eventPrefix(module)}pause`, remaining: session.remainingSeconds, source })})`);
    this._publish();
  }

  /** «Продовжити»: залишок часу від зараз, сесія знову в знімку з діючими налаштуваннями (і новими перевизначеннями). */
  resume(module: string, source: ModuleSource) {
    return this._serial(() => this._resume(module, source));
  }

  private async _resume(module: string, source: ModuleSource) {
    const session = this._sessionOf(module);
    if (!session || !isPaused(session)) return;
    const end = new Date(Date.now() + (session.remainingSeconds ?? 0) * 1000).toISOString();
    const rev = this._nextGuardRev();
    if (module === AWAKE_MODULE && !this._permissions.allowed('awake', 'sleepControl')) {
      return this._log('Керування сном вимкнено для модуля Awake або не видано дозвіл');
    }
    if (module === AWAKE_MODULE) (session as AwakeSession).until = end;
    else (session as SleeperSession).sleepAt = end;
    session.pausedAt = null;
    session.remainingSeconds = null;
    session.guardRev = rev;
    this._saveSession(module);
    this._log(`▶️ ${moduleTitle(module)}: продовжено до ${formatHhmm(end) ?? '—'} (${fieldsText({ event: `${eventPrefix(module)}resume`, until: formatHhmm(end) ?? '—', source })})`);
    this._publish();
  }

  // MARK: зміна часу сесії

  /** Хибні хвилини — `INVALID_VALUE` одразу, до черги: черга ковтає помилки команд. */
  async extend(module: string, minutes: number, source: ModuleSource) {
    const dto = ExtendSessionDto.parse({ minutes });
    return this._serial(() => this._extend(module, dto.minutes, source));
  }

  private _extend(module: string, minutes: number, source: ModuleSource) {
    const session = this._sessionForTimeChange(module);
    if (!session) return;

    const seconds = minutes * 60;
    const end = isPaused(session)
      ? (session.remainingSeconds ?? 0) + seconds
      : new Date(Date.parse(sessionEnd(session)) + seconds * 1000).toISOString();
    const fields = this._saveSessionTime(module, session, end);
    this._log(`⏱ ${moduleTitle(module)}: додано ${minutes} хв (${fieldsText({ event: `${eventPrefix(module)}extend`, ...fields, minutes, source })})`);
    this._publish();
  }

  /** Хибний час — `INVALID_VALUE` одразу, до черги: черга ковтає помилки команд. */
  async setEndAt(module: string, hhmm: string, source: ModuleSource) {
    const dto = EndAtSessionDto.parse({ value: hhmm });
    return this._serial(() => this._setEndAt(module, dto.value, source));
  }

  private _setEndAt(module: string, hhmm: string, source: ModuleSource) {
    const now = new Date();
    // Формат перевірив `EndAtSessionDto`, тож час є; `nextOccurrence` дає момент у (зараз, зараз + 24 год].
    const target = nextOccurrence(hhmm, now)!;
    const session = this._sessionForTimeChange(module);
    if (!session) return;

    const end = isPaused(session) ? Math.round((target.getTime() - now.getTime()) / 1000) : target.toISOString();
    const fields = this._saveSessionTime(module, session, end);
    this._log(`⏱ ${moduleTitle(module)}: час завершення змінено на ${hhmm} (${fieldsText({ event: `${eventPrefix(module)}endAt`, ...fields, value: hhmm, source })})`);
    this._publish();
  }

  private _sessionForTimeChange(module: string): AwakeSession | SleeperSession | null {
    const session = this._sessionOf(module);
    if (!session) {
      this._log(`⏱ ${moduleTitle(module)}: немає сесії для зміни часу`);
      return null;
    }
    if (module === AWAKE_MODULE && !this._permissions.allowed('awake', 'sleepControl')) {
      this._log('Керування сном вимкнено для модуля Awake або не видано дозвіл');
      return null;
    }
    return session;
  }

  /** Залишок у секундах на паузі або ISO кінця для сесії, що йде. */
  private _saveSessionTime(module: string, session: AwakeSession | SleeperSession, end: number | string): Record<string, string | number> {
    session.guardRev = this._nextGuardRev();
    if (typeof end === 'number') session.remainingSeconds = end;
    else if ('until' in session) session.until = end;
    else session.sleepAt = end;
    this._saveSession(module);
    return typeof end === 'number' ? { remaining: end } : { until: formatHhmm(end) ?? '—' };
  }

  // MARK: перевизначення для сесії (ModuleSessionsPort)

  session(module: string): ModuleSessionView | null {
    const session = this._sessionOf(module);
    if (!session) return null;
    const paused = isPaused(session);
    return {
      startedAt: session.startedAt,
      endsAt: paused ? null : sessionEnd(session),
      phase: paused ? 'paused' : 'running',
      pausedAt: session.pausedAt ?? null,
      remainingSeconds: paused ? (session.remainingSeconds ?? 0) : null,
    };
  }

  override(module: string, key: string): SettingValue | undefined {
    const session = this._sessionOf(module);
    if (!session || isPlanKey(module, key)) return this._drafts.get(module)?.[key];
    return session.overrides?.[key];
  }

  /** Без сесії і для тривалості — чернетка наступної; на паузі — сесія; поки йде — відмова. */
  writeOverride({ module, key, value }: SessionOverrideWrite): string | null {
    const session = this._sessionOf(module);
    if (!session || isPlanKey(module, key)) {
      const draft = { ...this._drafts.get(module), [key]: value };
      this._drafts.set(module, draft);
      this._settings.set(MAC_SESSIONS_STORE, draftKey(module), JSON.stringify(draft));
      return null;
    }
    if (!isPaused(session)) return SESSION_RUNNING_REFUSAL;
    session.overrides = { ...session.overrides, [key]: value };
    this._saveSession(module);
    return null;
  }

  /**
   * Чернетка переходить у нову сесію. Решта зникає, а вибрана тривалість лишається для наступної: рядок
   * «Тривалість» показує, що запустить «Старт», і не стрибає на значення за замовчуванням після старту.
   */
  private _takeDraft(module: string): SessionOverrides {
    const draft = this._drafts.get(module) ?? {};
    const kept = Object.fromEntries(Object.entries(draft).filter(([key]) => isPlanKey(module, key)));
    this._drafts.set(module, kept);
    this._settings.set(MAC_SESSIONS_STORE, draftKey(module), Object.keys(kept).length ? JSON.stringify(kept) : '');
    return draft;
  }

  private _sessionOf(module: string): AwakeSession | SleeperSession | null {
    if (module === AWAKE_MODULE) return this._awake;
    if (module === SLEEP_MODULE) return this._sleeper;
    return null;
  }

  private _saveSession(module: string) {
    if (module === AWAKE_MODULE) this._save(AWAKE_SESSION_KEY, this._awake);
    else this._save(SLEEPER_SESSION_KEY, this._sleeper);
  }

  // MARK: охорона у воркері

  private _lease(session: AwakeSession | SleeperSession): string {
    return String(session.guardRev ?? Date.parse(session.startedAt));
  }

  private async _onGuardReady(state: GuardState) {
    this._worker.sendGuard(this._modules.guardSnapshot());
    await this._sweepStaleLeases(state.leases, true);
    this._guardReady = true;
    if (this._last && !this._restored) {
      this._restored = true;
      await this._restoreAfterRestart(this._last);
    }
    this._sendSessions();
    await this._reconcileSessions(state);
  }

  /**
   * Після перезапуску сервера чи охорони: чинна сесія, якої нема серед оренд охорони, не повинна лишатись «активною» на
   * словах. Прострочену закриваємо, решту просимо плагін взяти знову (новий план). Раз на кожне підключення охорони.
   */
  private async _reconcileSessions(state: GuardState) {
    const has = (key: string) => state.leases.some((lease) => lease.key === key);
    const awake = this._awake && !isPaused(this._awake) ? this._awake : null;
    const sleeper = this._sleeper && !isPaused(this._sleeper) ? this._sleeper : null;
    if (awake && !has(AWAKE_CHANGES.sleep.key)) {
      if (Date.parse(awake.until) <= Date.now()) {
        this._log('Awake без оренди в охороні, час вийшов: сесію закрито');
        await this._stopAwake(STOP_REASON.timer, 'mac');
      } else {
        this._log('Awake без оренди в охороні: плагіну надіслано план знову');
        this._sendSessions();
      }
    }
    if (sleeper && !has(SLEEP_CHANGES.timer.key)) {
      if (Date.parse(sleeper.sleepAt) <= Date.now()) {
        this._log('Sleeper без оренди в охороні, час вийшов: сесію закрито');
        this._endSleeper(STOP_REASON.timer, 'mac', false);
      } else {
        this._log('Sleeper без оренди в охороні: плагіну надіслано план знову');
        this._sendSessions();
      }
    }
    if (awake && state.system?.sleepBlocked === false && has(AWAKE_CHANGES.sleep.key)) {
      this._log('Охорона тримає оренду Awake, але сон у системі не вимкнено: охорона виправляє сама');
    }
  }

  /**
   * Оренда сесії, якої вже нема (завершена, на паузі, лишилась від попереднього запуску), знімається. `closedOnly`
   * (після зміни плану) торкається лише модуля без чинної сесії: чинну плагін сам переносить (`transfer`) і підмітає.
   * `sleep.action` не чіпаємо: вона сама спливає за 15 с, а її зняття скасувало б заплановане присипляння.
   */
  private async _sweepStaleLeases(leases: readonly { key: string; lease: string }[], all: boolean) {
    const awake = this._awake && !isPaused(this._awake) ? this._lease(this._awake) : null;
    const sleeper = this._sleeper && !isPaused(this._sleeper) ? this._lease(this._sleeper) : null;
    for (const { key, lease } of leases) {
      if (key === SLEEP_CHANGES.action.key) continue;
      const isAwake = key.startsWith(`${AWAKE_MODULE}.`);
      const isSleep = key.startsWith(`${SLEEP_MODULE}.`);
      if (!isAwake && !isSleep) continue;
      const current = isAwake ? awake : sleeper;
      if (lease === current || (!all && current !== null)) continue;
      // The fade of a sleeper that has just put the Mac to sleep is released after the sleep, as the plugin does.
      await this._worker.releaseGuard({ key, lease, ...(key === SLEEP_CHANGES.fade.key ? { afterSeconds: 15 } : {}) });
    }
  }

  private async _onGuardChange(event: GuardChangeEvent) {
    if (this._guardSeen.has(event.id)) return this._worker.ackGuard(event.id);
    if (!event.ok) this._log(`Guard · ${event.title}: ${event.error ?? 'збій'}`);
    const reason = event.reason === 'emergencyStop' ? STOP_REASON.emergencyStop
      : event.reason === 'until' ? STOP_REASON.timer : STOP_REASON.interrupted;
    if (event.event === 'reapplied' || event.event === 'restored') {
      // Охорона виправила розбіжність із системою: сесію не чіпаємо, лише журнал (раз, id у guardSeen).
      this._log(`Guard · ${event.title}: ${event.event === 'reapplied' ? 'повернуто, система розійшлась з орендою' : 'зміну знято, лишилась без оренди'}`);
    } else if (event.reason !== 'release' && event.event !== 'applied') {
      if (event.key === AWAKE_CHANGES.sleep.key && this._awake && !isPaused(this._awake) && event.lease === this._lease(this._awake)) {
        await this._stopAwake(reason, 'mac', event);
      } else if (event.key === SLEEP_CHANGES.timer.key && this._sleeper && !isPaused(this._sleeper) && event.lease === this._lease(this._sleeper)) {
        this._endSleeper(reason, 'mac', false);
      }
    }
    this._rememberGuardEvent(event.id);
    this._worker.ackGuard(event.id);
  }

  private async _onGuardEvent(event: GuardEvent) {
    if (!this._guardSeen.has(event.id)) {
      await this._recordGuardEvent(event);
      this._rememberGuardEvent(event.id);
    }
    this._worker.ackGuard(event.id);
  }

  private async _recordGuardEvent(event: GuardEvent) {
    const reason = guardReasonText(event);
    if (event.by) this._log(`Аварійна зупинка воркера з термінала о ${formatHhmm(event.at) ?? event.at}: ${event.by}`);
    if (event.session === 'awake') {
      const session = this._awake;
      if (session && event.rev >= (session.guardRev ?? 0)) return this._stopAwake(reason, 'mac', event);
      // Воркер повернув сон за старим знімком, а тим часом почалась нова сесія: сон знову вимкне сам воркер (sleepBlock).
      return this._log(`Воркер завершив попередню сесію Awake (${reason}): подію пропущено`);
    }
    const session = this._sleeper;
    if (!session || event.rev < (session.guardRev ?? 0)) return this._log(`Воркер завершив попередній Sleeper (${reason}): подію пропущено`);
    if (!event.ok) this._log(`Sleeper: сон не повернуто перед засинанням: ${this._sleepError(event.error)}`);
    this._endSleeper(reason, 'mac', false);
  }

  /** Воркер щось зробив під час Awake: лише журнал і Telegram. */
  private async _onNotice(notice: WorkerNotice) {
    switch (notice.kind) {
      case 'sleepBlock':
        if (notice.ok) return this._log('Сон повернули посеред Awake: воркер вимкнув його знову');
        return this._stopAwake(`${STOP_REASON.interrupted}: ${this._sleepError(notice.error)}`, 'mac');
      case 'sleeperArm':
        this._log(`Таймер Sleeper не взято: ${notice.error ?? 'охорона не відповіла'}`);
        if (this._sleeper && !isPaused(this._sleeper)) this._endSleeper(`${STOP_REASON.interrupted}: ${notice.error ?? 'охорона не відповіла'}`, 'mac', false);
        return;
      case 'lidLock':
        return this._log(notice.ok ? 'Кришку закрито: екран заблоковано' : 'Кришку закрито: екран погашено, блокування недоступне');
      case 'shortcut':
        return this._log(`Скорочення «${notice.name ?? '?'}» не запущено: ${notice.error ?? 'невідома помилка'}`);
      case 'power':
        return this._sayState('power', notice.power, () =>
          this._say('system', 'power', notice.power === 'BAT' ? '🔌 Живлення відключено' : '🔌 Живлення підключено', {
            power: notice.power,
            battery: notice.battery ?? '?',
          }),
        );
      case 'batteryLow': {
        const stopAt = this._percent(this._effective(AWAKE_MODULE, 'stop.battery', 'battery'), BATTERY_STOP_DEFAULT);
        return this._say('system', 'batteryLow', '🪫 Низький заряд', { battery: notice.battery ?? '?', stop_at: stopAt });
      }
      case 'thermal':
        return this._sayThermal(notice.thermal);
    }
  }

  private _rememberGuardEvent(id: string) {
    this._guardSeen.remember(id, GUARD_SEEN_LIMIT);
  }

  /**
   * Сесії на паузі в знімок не йдуть. Значення — діючі для сесії (перевизначення або за замовчуванням): «Гасити екран»
   * для обох джерел (воркер сам бачить живлення), пороги заряду — від акумулятора, решта — для поточного джерела, тож
   * зміна джерела шле новий знімок.
   */
  private _sendSessions() {
    // Плагіни отримують сесії й без охорони: вони самі чекають на неї й беруть зміни, щойно вона підніметься.
    if (!this._config.standalone) return;
    const power = powerSourceOf(this._last);
    const awake = this._awake && !isPaused(this._awake) ? this._awake : null;
    const sleeper = this._sleeper && !isPaused(this._sleeper) ? this._sleeper : null;
    const sessions = buildWorkerSessions({
      rev: this._nextGuardRev(),
      awake,
      // До першого стану після старту прострочений Sleeper лише закривається, Mac не засинає.
      sleeper: this._restored || !sleeper || Date.parse(sleeper.sleepAt) > Date.now() ? sleeper : null,
      settings: {
        awakeBatteryStop: this._number(this._effective(AWAKE_MODULE, 'stop.battery', 'battery')),
        awakeBatteryWarn: this._number(this._modules.context('system').setting('battery.warn') ?? BATTERY_WARN_DEFAULT),
        awakeThermalStop: String(this._effective(AWAKE_MODULE, 'stop.thermal', power)),
        awakeDisplayOff: {
          ac: this._number(this._effective(AWAKE_MODULE, 'display.off', 'ac')),
          battery: this._number(this._effective(AWAKE_MODULE, 'display.off', 'battery')),
        },
        awakeBatteryDim: this._effective(AWAKE_MODULE, 'battery.dim', 'battery') !== false,
        awakeLockOnLidClose: this._effective(AWAKE_MODULE, 'lock.lidClose', power) !== false,
        sleeperBattery: this._number(this._effective(SLEEP_MODULE, 'sleepOnBattery', 'battery')),
        sleeperHeat: String(this._effective(SLEEP_MODULE, 'sleepOnHeat', power)),
        sleeperFade: this._effective(SLEEP_MODULE, 'fadeSound', power) !== false,
      },
    });
    this._worker.configurePlugin({
      id: 'awake', enabled: true, config: { rev: sessions.rev, session: sessions.awake, keys: this._changeKeys(AWAKE_CHANGES) },
    }, false);
    this._worker.configurePlugin({
      id: 'sleeper', enabled: true, config: { rev: sessions.rev, session: sessions.sleeper, keys: this._changeKeys(SLEEP_CHANGES) },
    }, false);
    void this._serial(() => this._sweepStaleLeases(this._worker.guardLeases, false));
  }

  private _changeKeys(changes: Record<string, { key: string }>): Record<string, string> {
    return Object.fromEntries(Object.entries(changes).map(([name, { key }]) => [name, key]));
  }

  /** Від часу, але строго більший за попередній: подія зі старшим `rev` належить новішому знімку. */
  private _nextGuardRev(): number {
    this._guardRev = Math.max(Date.now(), this._guardRev + 1);
    return this._guardRev;
  }

  // MARK: стан Mac

  private async _onState(state: WorkerState | null) {
    if (!state) return;
    // Частину значень знімка взято для джерела живлення: змінилось джерело — новий знімок.
    const powerChanged = this._last !== null && powerSourceOf(this._last) !== powerSourceOf(state);
    this._last = state;
    if (powerChanged) this._sendSessions();
    if (!this._restored && this._guardReady) {
      this._restored = true;
      await this._restoreAfterRestart(state);
    }
  }

  /** Лише сповіщення: при критичному нагріві сон повертає воркер (охорона), і сесія закривається його подією. */
  private _sayThermal(thermal: WorkerState['thermal']) {
    if (thermal === 'critical') {
      // Сповіщення про попередній стан, що ще чекає, вже неправдиве: зняти його.
      const pending = this._stateNotices.get('thermal');
      if (pending?.timer) clearTimeout(pending.timer);
      if (pending) pending.timer = null;
      return;
    }
    this._sayState('thermal', thermal, () => this._sayThermalNow(thermal));
  }

  /**
   * Стан, що може миготіти (живлення, нагрів): сповіщає, лише коли новий стан простояв `STATE_NOTICE_DEBOUNCE_MS` і
   * відрізняється від того, про який уже сказали. Повернувся до сказаного раніше — нічого не шлемо.
   */
  private _sayState(kind: string, value: string, say: () => void) {
    const entry: StateNoticeEntry = this._stateNotices.get(kind) ?? { timer: null, said: null };
    this._stateNotices.set(kind, entry);
    if (entry.timer) clearTimeout(entry.timer);
    entry.timer = null;
    if (entry.said === value) return;
    // Відкладене слово йде в тій самій черзі, що й решта подій сесій: не стає між двома кроками одного обробника.
    entry.timer = setTimeout(() => {
      void this._serial(() => {
        entry.timer = null;
        entry.said = value;
        say();
      });
    }, STATE_NOTICE_DEBOUNCE_MS);
  }

  private _sayThermalNow(thermal: WorkerState['thermal']) {
    switch (thermal) {
      case 'critical':
        return;
      case 'serious':
        return this._say('system', 'thermal', '🔥 Сильний перегрів', { thermal, hint: 'відкрий кришку або дай охолонути' });
      case 'fair':
        return this._say('system', 'thermal', '🌡 Помірне нагрівання', { thermal });
      case 'nominal':
        return this._say('system', 'thermal', '✅ Температура в нормі', { thermal });
    }
  }

  /** Перший стан після старту сервера: звіряємо збережені сесії з тим, що є на Mac насправді. */
  private async _restoreAfterRestart(state: WorkerState) {
    const now = Date.now();
    if (this._sleeper && !isPaused(this._sleeper) && now >= Date.parse(this._sleeper.sleepAt)) {
      // Присипляти Mac одразу після запуску сервера несподівано: сесію лише закриваємо.
      this._endSleeper(STOP_REASON.interrupted, 'mac', true);
    }
    // Сон могли повернути, поки сервер не працював: поки сесія триває, його знову вимикає воркер (sleepBlock).
    // На паузі сон має бути увімкнений, як і без сесії.
    if (this._awake && !isPaused(this._awake)) return;
    if (state.sleepBlocked && !scriptSessionAlive()) await this._restoreSleep('після збою: сон лишився вимкненим без активної сесії');
  }

  // MARK: допоміжне

  /** Сесії змінились: стан для клієнтів і новий знімок охорони для воркера. */
  private _publish() {
    this._sendSessions();
    // Сесія на паузі не тримає Mac: для стану Mac вона неактивна і без кінця, але початок лишається (сесія є).
    const awake = this._awake && !isPaused(this._awake) ? this._awake : null;
    const sleeper = this._sleeper && !isPaused(this._sleeper) ? this._sleeper : null;
    this._bridge.setSessionFields({
      active: awake !== null,
      until: awake?.until ?? null,
      startedAt: this._awake?.startedAt ?? null,
      duration: this._awake?.duration ?? null,
      sleepStartedAt: this._sleeper?.startedAt ?? null,
      sleepAt: sleeper?.sleepAt ?? null,
    });
  }

  private _say(source: string, type: string, title: string, fields: Record<string, string | number>) {
    this._log(`${title} (${fieldsText({ event: type, ...fields })})`);
    this._events.notify(new ModuleNotifyEvent({ source, type, title, fields }));
  }

  private _log(text: string) {
    this._logger.log(text);
    this._bridge.logs$.next({ at: new Date().toISOString(), text });
  }

  private _powerFields(): Record<string, string | number> {
    return { battery: this._last?.battery ?? '?', power: this._last?.power ?? 'unknown' };
  }

  private _sleepError(error: string | undefined): string {
    return error?.includes('sudoers') ? 'немає правила sudoers для pmset, запусти scripts/install.sh' : (error ?? 'воркер не відповів');
  }

  /** Діюче для сесії значення: перевизначення сесії (чи чернетки) або значення модуля за замовчуванням для джерела. */
  private _effective(module: string, key: string, power: PowerSourceKey): SettingValue {
    return this._modules.sessionSetting(module, key, power);
  }

  private _number(value: SettingValue | undefined): number | null {
    return typeof value === 'number' ? value : null;
  }

  private _percent(value: SettingValue | undefined, fallback: number): number {
    const percent = Number(value);
    return Number.isFinite(percent) && percent >= 0 && percent <= 100 ? percent : fallback;
  }

  private _load<T>(key: string): T | null {
    const raw = this._settings.get(MAC_SESSIONS_STORE, key);
    if (typeof raw !== 'string' || !raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  private _save(key: string, session: AwakeSession | SleeperSession | null) {
    // Пауза і перевизначення зберігаються разом із сесією: перезапуск сервера лишає сесію на паузі.
    this._settings.set(MAC_SESSIONS_STORE, key, session ? JSON.stringify(session) : '');
  }
}

function isPaused(session: SessionCommon): boolean {
  return Boolean(session.pausedAt);
}

/** Кінець сесії, поки вона йде. */
function sessionEnd(session: AwakeSession | SleeperSession): string {
  return 'until' in session ? session.until : session.sleepAt;
}

/** Ключ тривалості (зокрема `<key>@battery`): перевизначення пише чернетку наступної сесії. */
function isPlanKey(module: string, key: string): boolean {
  return (PLAN_SETTING_KEYS[module] ?? []).some((plan) => key === plan || key === `${plan}${POWER_DB_SUFFIX}`);
}

function draftKey(module: string): string {
  return module === AWAKE_MODULE ? AWAKE_DRAFT_KEY : SLEEPER_DRAFT_KEY;
}

function moduleTitle(module: string): string {
  return module === AWAKE_MODULE ? 'Awake' : 'Sleeper';
}

/** Подія журналу: як `sleep.start` у Sleeper. */
function eventPrefix(module: string): string {
  return module === AWAKE_MODULE ? '' : 'sleep.';
}

/** `event=start until=10:00 …` — формат рядка журналу, який уже читають сторінки. */
function fieldsText(fields: Record<string, string | number>): string {
  return Object.entries(fields)
    .map(([key, value]) => `${key}=${value}`)
    .join(' ');
}

function scriptSessionAlive(): boolean {
  if (!existsSync(SCRIPT_PID_FILE)) return false;
  const pid = Number(readFileSync(SCRIPT_PID_FILE, 'utf8').trim());
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}
