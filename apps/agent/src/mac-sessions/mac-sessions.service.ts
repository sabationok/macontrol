import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { filter, type Subscription } from 'rxjs';
import type { GuardEvent, SessionSource, SettingValue, WorkerHello, WorkerState } from '@macontrol/contracts';
import { formatHhmm } from '../common/format-hhmm';
import { AGENT_CONFIG, AgentConfig } from '../config/agent-config';
import { MacBridgeService, type ServerCommand } from '../mac-bridge/services/mac-bridge.service';
import { MacWorkerService } from '../mac-worker/mac-worker.service';
import { MacPermissionsService } from '../mac-permissions/mac-permissions.service';
import { ModulesService } from '../modules/modules.service';
import { SettingsService } from '../settings/settings.service';
import { TelegramNotificationsService } from '../telegram/notifications';
import {
  AWAKE_DEFAULT_DURATION,
  AWAKE_SESSION_KEY,
  AWAKE_THERMAL_STOP,
  BATTERY_STOP_DEFAULT,
  BATTERY_WARN_DEFAULT,
  GUARD_SEEN_LIMIT,
  GUARD_SETTING_KEYS,
  MAC_SESSIONS_STORE,
  SHORTCUT,
  SLEEPER_BATTERY_DEFAULT,
  SLEEPER_HEAT_DEFAULT,
  SLEEPER_SESSION_KEY,
  STOP_REASON,
} from './constants/mac-sessions';
import { buildWorkerGuard } from './helpers/build-worker-guard';
import { durationSeconds } from './helpers/duration-seconds';
import { guardReasonText } from './helpers/guard-reason-text';
import type { AwakeSession, SleepRestoreResult, SleeperSession } from './types/mac-session.types';

/** Сесія скрипта `awake` з термінала: її сон сервер не чіпає. */
const SCRIPT_PID_FILE = join(homedir(), '.config/awake/session.pid');

/**
 * Сесії Awake і Sleeper на сервері (лише режим standalone; зі старим транспортом їх веде аппка).
 * Сервер володіє даними: сесії, налаштування, історія, Telegram; вирішує, коли почати, що одна сесія закриває іншу,
 * коли попередити про батарею. Стежить і перемикає воркер: сервер шле йому знімок охорони (WorkerGuard) на кожну
 * зміну і після кожного `hello`, а воркер сам завершує Awake (час, батарея, нагрів) і Sleeper (час, рання батарея чи
 * нагрів), сам повертає сон і присипляє Mac, а тоді звітує подію. Сервер її лише записує і підтверджує.
 * Назовні сесії йдуть тими самими потоками моста, що й від аппки: стан, `sessions$`, `sleepTimers$`, `logs$`.
 * Лишаються на сервері (наступний крок — теж у воркер): гасіння екрана `_dim`, фокус, скорочення, реакції на кришку,
 * попередження про батарею.
 */
@Injectable()
export class MacSessionsService implements OnModuleInit, OnModuleDestroy {
  private readonly _logger = new Logger(MacSessionsService.name);
  private readonly _subscriptions: Subscription[] = [];
  private _awake: AwakeSession | null = null;
  private _sleeper: SleeperSession | null = null;
  /** Попередній стан воркера: за ним видно переходи (живлення, кришка, нагрів). */
  private _last: WorkerState | null = null;
  private _batteryWarned = false;
  /** Екран уже гасили в цей період бездіяльності. */
  private _dimmed = false;
  private _restored = false;
  /** Фокус «Сон» увімкнув сам Awake, коли закрили кришку: його й вимкнемо. */
  private _focusByAwake = false;
  /** `rev` останнього знімка охорони. Від часу, тож росте й через перезапуски сервера. */
  private _guardRev = 0;
  /** Id уже записаних подій воркера: та сама може прийти наживо і ще раз у `hello.pending`. */
  private readonly _guardSeen = new Set<string>();

  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _bridge: MacBridgeService,
    private readonly _worker: MacWorkerService,
    private readonly _settings: SettingsService,
    private readonly _permissions: MacPermissionsService,
    private readonly _modules: ModulesService,
    private readonly _notifications: TelegramNotificationsService,
  ) {}

  onModuleInit() {
    if (!this._config.standalone) return;
    this._awake = this._load<AwakeSession>(AWAKE_SESSION_KEY);
    this._sleeper = this._load<SleeperSession>(SLEEPER_SESSION_KEY);
    this._guardRev = Math.max(this._awake?.guardRev ?? 0, this._sleeper?.guardRev ?? 0);
    this._publish();
    this._subscriptions.push(
      this._bridge.serverCommands$.subscribe((request) => void this._handle(request)),
      this._worker.state$.subscribe((state) => void this._onState(state)),
      this._worker.started$.subscribe((hello) => void this._onWorkerHello(hello)),
      this._worker.guardEvents$.subscribe((event) => void this._onGuardEvent(event)),
      this._modules.settingChanged$
        .pipe(filter(({ module, key }) => GUARD_SETTING_KEYS.includes(`${module}.${key}`)))
        .subscribe(() => this._sendGuard()),
    );
  }

  onModuleDestroy() {
    this._subscriptions.forEach((subscription) => subscription.unsubscribe());
  }

  // MARK: команди

  private async _handle({ command, source }: ServerCommand) {
    switch (command.action) {
      case 'start':
        return this._startAwake(command.duration ?? this._awakeSetting<string>('duration') ?? AWAKE_DEFAULT_DURATION, source);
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

  // MARK: Awake

  private async _startAwake(duration: string, source: SessionSource) {
    const seconds = durationSeconds(duration);
    if (seconds === null) return this._log(`Awake: незрозуміла тривалість «${duration}»`);
    if (!this._permissions.allowed('awake', 'sleepControl')) return this._log('Керування сном вимкнено для модуля Awake або не видано дозвіл');
    // Одна сесія за раз: Awake закриває Sleeper.
    this._endSleeper(STOP_REASON.awake, source, false);
    const now = new Date();
    const previous = this._awake;
    if (!previous) {
      const result = await this._worker.run('sleepDisabled', true);
      if (!result.ok) return this._log(`Awake не запущено: ${this._sleepError(result.error)}`);
    }
    const session: AwakeSession = {
      startedAt: now.toISOString(),
      until: new Date(now.getTime() + seconds * 1000).toISOString(),
      duration,
      source,
      guardRev: this._nextGuardRev(),
    };
    this._awake = session;
    this._batteryWarned = false;
    this._save(AWAKE_SESSION_KEY, session);
    const battery = this._last?.battery ?? null;
    const fields = { until: formatHhmm(session.until) ?? '—', duration, ...this._powerFields() };
    // Сесія вже йшла: новий час рахується з нуля, сон не вмикається й не вимикається.
    const event = previous ? 'restart' : 'start';
    const title = previous ? '🔁 Сесію перезапущено' : '☕️ Сон заблоковано';
    this._log(`${title} (${fieldsText({ event, ...fields })})`);
    this._bridge.sessions$.next({ event, at: session.startedAt, source, duration, battery });
    if (!previous) await this._runShortcut(SHORTCUT.awakeStart);
    this._notifications.notify({ source: 'awake', type: 'start', title, fields });
    this._publish();
  }

  /** `restored` — сон уже повернув воркер (подія охорони); інакше його повертає сервер. */
  private async _stopAwake(reason: string, source: SessionSource, restored: SleepRestoreResult | null = null) {
    const session = this._awake;
    if (!session) return;
    this._awake = null;
    this._save(AWAKE_SESSION_KEY, null);
    await this._focusOffByAwake();
    await this._runShortcut(SHORTCUT.awakeStop);
    const result = restored ?? (await this._worker.run('sleepDisabled', false));
    if (!result.ok) this._log(`Сон не повернуто: ${this._sleepError(result.error)}`);
    const title = '😴 Сон повернуто';
    const fields = { reason, ...this._powerFields() };
    this._log(`${title} (${fieldsText({ event: 'stop', ...fields })})`);
    this._bridge.sessions$.next({ event: 'stop', at: new Date().toISOString(), source, battery: this._last?.battery ?? null, reason });
    this._notifications.notify({ source: 'awake', type: 'stop', title, fields });
    this._publish();
  }

  /** Сон лишився вимкненим без сесії (збій, вимкнення живлення) або власник натиснув «Повернути сон». */
  private async _restoreSleep(reason: string) {
    if (this._awake) return this._stopAwake(reason, 'mac');
    const result = await this._worker.run('sleepDisabled', false);
    this._log(result.ok ? `🛌 Сон повернуто (${fieldsText({ event: 'off', reason })})` : `Сон не повернуто: ${this._sleepError(result.error)}`);
  }

  // MARK: Sleeper

  private async _startSleeper(minutes: number, source: SessionSource) {
    if (minutes <= 0) return this._endSleeper(STOP_REASON.cancelled, source, false);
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
    };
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

  // MARK: охорона у воркері

  /** Воркер (пере)запустився: спершу записати події, які він зробив без нас, тоді надіслати свій знімок (він головний). */
  private async _onWorkerHello(hello: WorkerHello) {
    for (const event of hello.pending) await this._onGuardEvent(event);
    this._sendGuard();
  }

  /** Воркер сам завершив сесію: записати це як завершення сесії (історія, журнал, Telegram) і підтвердити. */
  private async _onGuardEvent(event: GuardEvent) {
    if (!this._guardSeen.has(event.id)) {
      this._rememberGuardEvent(event.id);
      await this._recordGuardEvent(event);
    }
    this._worker.ackGuard(event.id);
  }

  private async _recordGuardEvent(event: GuardEvent) {
    const reason = guardReasonText(event);
    if (event.session === 'awake') {
      const session = this._awake;
      if (session && event.rev >= (session.guardRev ?? 0)) return this._stopAwake(reason, 'mac', event);
      this._log(`Воркер завершив попередню сесію Awake (${reason}): подію пропущено`);
      // Воркер повернув сон за старим знімком, а тим часом почалась нова сесія: сон посеред неї не повертається.
      if (session && event.ok) await this._blockSleepAgain();
      return;
    }
    const session = this._sleeper;
    if (!session || event.rev < (session.guardRev ?? 0)) return this._log(`Воркер завершив попередній Sleeper (${reason}): подію пропущено`);
    if (!event.ok) this._log(`Sleeper: сон не повернуто перед засинанням: ${this._sleepError(event.error)}`);
    // Mac засинає за паузу після події (воркер чекає, щоб сповіщення встигло піти).
    this._endSleeper(reason, 'mac', false);
  }

  private async _blockSleepAgain() {
    const result = await this._worker.run('sleepDisabled', true);
    if (!result.ok) await this._stopAwake(`${STOP_REASON.interrupted}: ${this._sleepError(result.error)}`, 'mac');
  }

  private _rememberGuardEvent(id: string) {
    this._guardSeen.add(id);
    if (this._guardSeen.size <= GUARD_SEEN_LIMIT) return;
    const oldest = this._guardSeen.values().next().value;
    if (oldest !== undefined) this._guardSeen.delete(oldest);
  }

  /** Знімок з поточних сесій і налаштувань. Шлеться на кожну зміну; без воркера — після його `hello`. */
  private _sendGuard() {
    if (!this._config.standalone) return;
    this._worker.sendGuard(
      buildWorkerGuard({
        rev: this._nextGuardRev(),
        awake: this._awake,
        // До першого стану після старту прострочений Sleeper лише закривається (`_restoreAfterRestart`), Mac не засинає.
        sleeper: this._restored || !this._sleeper || Date.parse(this._sleeper.sleepAt) > Date.now() ? this._sleeper : null,
        settings: {
          awakeBatteryStop: String(this._awakeSetting('batteryStop') ?? BATTERY_STOP_DEFAULT),
          awakeThermalStop: AWAKE_THERMAL_STOP,
          sleeperBattery: String(this._modules.context('sleep').setting('sleepOnBattery') ?? SLEEPER_BATTERY_DEFAULT),
          sleeperHeat: String(this._modules.context('sleep').setting('sleepOnHeat') ?? SLEEPER_HEAT_DEFAULT),
        },
      }),
    );
  }

  /** Від часу, але строго більший за попередній: подія зі старшим `rev` належить новішому знімку. */
  private _nextGuardRev(): number {
    this._guardRev = Math.max(Date.now(), this._guardRev + 1);
    return this._guardRev;
  }

  // MARK: стан Mac

  private async _onState(state: WorkerState | null) {
    if (!state) return;
    const last = this._last;
    this._last = state;
    if (!this._restored) {
      this._restored = true;
      await this._restoreAfterRestart(state);
    }
    if (!this._awake || !last) return;
    if (state.power !== last.power && state.power !== 'unknown' && last.power !== 'unknown') {
      const title = state.power === 'BAT' ? '🔌 Живлення відключено' : '🔌 Живлення підключено';
      this._say('system', 'power', title, { power: state.power, battery: state.battery ?? '?' });
    }
    await this._checkBattery(state);
    if (!this._awake) return;
    if (state.thermal !== last.thermal) await this._onThermal(state.thermal);
    if (!this._awake) return;
    // Mac не засне і сам не заблокується, тож закриту кришку блокує сервер.
    if (state.lidClosed && !last.lidClosed && this._awakeSetting<boolean>('lockOnLidClose') !== false) {
      const result = await this._worker.run('lock');
      this._log(result.ok ? 'Кришку закрито: екран заблоковано' : 'Кришку закрито: екран погашено, блокування недоступне');
    }
    if (state.lidClosed !== last.lidClosed) await this._setLidFocus(state.lidClosed);
    this._dim(state);
  }

  /** Закрита кришка під Awake вмикає фокус «Сон» (сповіщення мовчать). Відкриття кришки вимикає його, якщо ввімкнув Awake. */
  private async _setLidFocus(lidClosed: boolean) {
    if (!lidClosed) return this._focusOffByAwake();
    if (this._focusByAwake) return;
    if (await this._runShortcut(SHORTCUT.focusSleepOn)) this._focusByAwake = true;
  }

  private async _focusOffByAwake() {
    if (!this._focusByAwake) return;
    this._focusByAwake = false;
    await this._runShortcut(SHORTCUT.focusSleepOff);
  }

  /** Запускає скорочення власника з «Команд». Нема скорочення чи збій — лише запис у журнал, сесія не зупиняється. */
  private async _runShortcut(name: string): Promise<boolean> {
    const result = await this._worker.run('shortcut', undefined, name);
    if (!result.ok) this._log(`Скорочення «${name}» не запущено: ${result.error}`);
    return result.ok;
  }

  /** Лише попередження: сон на низькому заряді повертає воркер (охорона), подія приходить у `_onGuardEvent`. */
  private async _checkBattery(state: WorkerState) {
    if (state.power !== 'BAT' || state.battery === null) {
      this._batteryWarned = false;
      return;
    }
    const stopAt = this._percent(this._awakeSetting('batteryStop'), BATTERY_STOP_DEFAULT);
    if (state.battery <= stopAt) return;
    const warnAt = this._percent(this._modules.context('system').setting('batteryWarn'), BATTERY_WARN_DEFAULT);
    if (state.battery <= warnAt && !this._batteryWarned) {
      this._batteryWarned = true;
      this._say('system', 'batteryLow', '🪫 Низький заряд', { battery: state.battery, stop_at: stopAt });
    }
  }

  /** Лише сповіщення: при критичному нагріві сон повертає воркер (охорона), і сесія закривається його подією. */
  private async _onThermal(thermal: WorkerState['thermal']) {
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

  /** «Гасити екран під час сесії»: один раз за кожен період бездіяльності. −1 — як у системі. */
  private _dim(state: WorkerState) {
    const limit = Number(this._awakeSetting('displayOff') ?? -1);
    if (!(limit > 0)) return;
    if (state.idleSeconds < 2) this._dimmed = false;
    if (this._dimmed || state.idleSeconds < limit) return;
    this._dimmed = true;
    void this._worker.run('displayOff');
  }

  /** Перший стан після старту сервера: звіряємо збережені сесії з тим, що є на Mac насправді. */
  private async _restoreAfterRestart(state: WorkerState) {
    const now = Date.now();
    if (this._sleeper && now >= Date.parse(this._sleeper.sleepAt)) {
      // Присипляти Mac одразу після запуску сервера несподівано: сесію лише закриваємо.
      this._endSleeper(STOP_REASON.interrupted, 'mac', true);
    }
    if (this._awake) {
      // Сон могли повернути, поки сервер не працював: сесія триває, тож вимикаємо його знову.
      if (now < Date.parse(this._awake.until) && !state.sleepBlocked) {
        const result = await this._worker.run('sleepDisabled', true);
        if (!result.ok) await this._stopAwake(`${STOP_REASON.interrupted}: ${this._sleepError(result.error)}`, 'mac');
      }
      return;
    }
    if (state.sleepBlocked && !scriptSessionAlive()) await this._restoreSleep('після збою: сон лишився вимкненим без активної сесії');
  }

  // MARK: допоміжне

  /** Сесії змінились: стан для клієнтів і новий знімок охорони для воркера. */
  private _publish() {
    this._sendGuard();
    this._bridge.setSessionFields({
      active: this._awake !== null,
      until: this._awake?.until ?? null,
      startedAt: this._awake?.startedAt ?? null,
      duration: this._awake?.duration ?? null,
      sleepStartedAt: this._sleeper?.startedAt ?? null,
      sleepAt: this._sleeper?.sleepAt ?? null,
    });
  }

  private _say(source: string, type: string, title: string, fields: Record<string, string | number>) {
    this._log(`${title} (${fieldsText({ event: type, ...fields })})`);
    this._notifications.notify({ source, type, title, fields });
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

  private _awakeSetting<T extends SettingValue>(key: string): T | undefined {
    return this._modules.context('awake').setting<T>(key);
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
    this._settings.set(MAC_SESSIONS_STORE, key, session ? JSON.stringify(session) : '');
  }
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
