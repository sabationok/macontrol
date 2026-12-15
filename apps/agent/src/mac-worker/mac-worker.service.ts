import { Inject, Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { BehaviorSubject, Subject } from 'rxjs';
import type {
  CpuReport,
  GuardApply,
  GuardChangeEvent,
  GuardEvent,
  GuardLeaseState,
  GuardRelease,
  GuardSnapshot,
  GuardState,
  MemoryFastReport,
  MemoryReport,
  PluginConfig,
  PluginStatus,
  WorkerNotice,
  ProximityReport,
  ServerToWorkerMessage,
  TrafficReport,
  WorkerAction,
  WorkerHello,
  WorkerResult,
  WorkerState,
  WorkerToServerMessage,
} from '@macontrol/contracts';
import { AGENT_CONFIG, AgentConfig } from '../config/agent-config';
import { messageMeta } from '../debug/helpers/message-kind';
import { DebugRecorderService } from '../debug/services/debug-recorder.service';

/** Пауза перед новим запуском воркера, якщо він завершився або його файла немає. */
const RESTART_MS = 3_000;
/** Скільки чекаємо відповідь на запит. */
const REQUEST_TIMEOUT_MS = 5_000;

interface Pending {
  resolve: (result: WorkerResult) => void;
  timer: NodeJS.Timeout;
}

/**
 * Воркер на чистому Swift: підпроцес сервера і єдиний, хто звертається до macOS.
 * Сервер шле йому запити (примітиви) і отримує стан; рішень воркер не приймає.
 */
@Injectable()
export class MacWorkerService implements OnApplicationShutdown {
  private readonly _logger = new Logger(MacWorkerService.name);
  /** null — воркер не запущений або ще не дав стану. */
  readonly state$ = new BehaviorSubject<WorkerState | null>(null);
  /**
   * Воркер (пере)запустився: стан сканування в ньому скинуто, сервер має повторити свої запити.
   */
  readonly started$ = new Subject<WorkerHello>();
  /** Знімок окремого guard після підключення та повтору непідтверджених подій. */
  readonly guardState$ = new Subject<GuardState>();
  /** Воркер сам завершив сесію за знімком охорони. Сервер записує подію і підтверджує `ackGuard`. */
  readonly guardEvents$ = new Subject<GuardEvent>();
  readonly guardChanges$ = new Subject<GuardChangeEvent>();
  private _guardLeases: GuardLeaseState[] = [];
  /** Оренди охорони, як вона їх востаннє повідомила. */
  get guardLeases(): readonly GuardLeaseState[] {
    return this._guardLeases;
  }
  private readonly _guardHeartbeat = setInterval(() => {
    if (this._guardLeases.length) this._write({ type: 'guard.ping', data: {} });
  }, 60_000).unref();
  /** Дія чи спостереження воркера під час Awake: сервер пише журнал і Telegram. */
  readonly notices$ = new Subject<WorkerNotice>();
  /** Bluetooth-пристрої поруч, поки сервер увімкнув `bluetoothScan`. */
  readonly proximity$ = new Subject<ProximityReport>();
  /** Повний звіт про памʼять (модуль «Памʼять»). */
  readonly memory$ = new Subject<MemoryReport>();
  readonly memoryFast$ = new Subject<MemoryFastReport>();
  readonly pluginStatus$ = new BehaviorSubject<ReadonlyMap<string, PluginStatus>>(new Map());
  private readonly _pluginConfigs = new Map<string, PluginConfig>();
  private _workerReady = false;
  /** Звіт трафіку процесів (модуль «Трафік»): раз на `TRAFFIC_REPORT_INTERVAL_MS`. Воркер до 0.6.0 не шле. */
  readonly traffic$ = new Subject<TrafficReport>();
  /** Процесор Mac (воркер 0.7.0+), раз на `CPU_REPORT_INTERVAL_MS`. */
  readonly cpu$ = new Subject<CpuReport>();
  private _process: ChildProcessWithoutNullStreams | null = null;
  private readonly _pending = new Map<string, Pending>();
  private _stopping = false;
  private _missingLogged = false;
  /** Типи рядків, яких цей сервер не знає (воркер новіший): кожен лише раз у журнал. */
  private readonly _unknownTypes = new Set<string>();

  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _debug: DebugRecorderService,
  ) {}

  start() {
    if (this._process || this._stopping) return;
    const path = this._config.workerPath;
    if (!path || !existsSync(path)) {
      if (!this._missingLogged) this._logger.error(`worker binary not found: ${path ?? '(MACONTROL_WORKER not set)'}`);
      this._missingLogged = true;
      this._retry();
      return;
    }
    this._missingLogged = false;
    const child = spawn(path, [], { stdio: ['pipe', 'pipe', 'pipe'] });
    this._process = child;
    createInterface({ input: child.stdout }).on('line', (line) => this._handleLine(line));
    child.stderr.on('data', (chunk: Buffer) => this._logger.warn(`worker: ${chunk.toString().trim()}`));
    child.on('error', (error) => this._logger.error(`worker failed to start: ${error.message}`));
    child.on('close', (code) => {
      this._process = null;
      this._workerReady = false;
      this._guardLeases = [];
      this.pluginStatus$.next(new Map());
      this.state$.next(null);
      this._failPending('worker exited');
      if (this._stopping) return;
      this._logger.warn(`worker exited with code ${code}, restarting`);
      this._retry();
    });
  }

  /** Виконати примітив. Не кидає: збій приходить як `ok: false`. */
  run(action: WorkerAction, value?: number | boolean, name?: string, timeoutMs = REQUEST_TIMEOUT_MS): Promise<WorkerResult> {
    return this._request({ type: 'request', data: { id: randomUUID(), action, value, name } }, timeoutMs);
  }

  private _request(message: Extract<ServerToWorkerMessage, { type: 'request' | 'guard.apply' | 'guard.release' }>, timeoutMs: number): Promise<WorkerResult> {
    const { id } = message.data;
    const child = this._process;
    if (!child) return Promise.resolve({ id, ok: false, error: 'worker is not running' });
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this._pending.delete(id);
        resolve({ id, ok: false, error: 'worker did not answer' });
      }, timeoutMs);
      this._pending.set(id, { resolve, timer });
      this._write(message);
    });
  }

  sendGuard(guard: GuardSnapshot) {
    this._write({ type: 'guard.snapshot', data: guard });
  }

  applyGuard(change: Omit<GuardApply, 'id'>): Promise<WorkerResult> {
    return this._request({ type: 'guard.apply', data: { ...change, id: randomUUID() } }, 15_000);
  }

  releaseGuard(change: Omit<GuardRelease, 'id'>): Promise<WorkerResult> {
    return this._request({ type: 'guard.release', data: { ...change, id: randomUUID() } }, 15_000);
  }

  /** Подію записано: воркер прибирає її з кешу. */
  ackGuard(id: string) {
    this._write({ type: 'guardAck', data: { id } });
  }

  configurePlugin(config: PluginConfig, replay = true) {
    if (replay) this._pluginConfigs.set(config.id, config);
    if (this._workerReady) this._write({ type: 'plugin.config', data: config });
  }

  onApplicationShutdown() {
    this._stopping = true;
    clearInterval(this._guardHeartbeat);
    // Закритий stdin — сигнал воркеру завершитись (з активною охороною він доохороняє сам, «сиротою»).
    this._process?.stdin.end();
  }

  private _write(message: ServerToWorkerMessage) {
    const child = this._process;
    if (!child || child.stdin.destroyed) return;
    this._record('out', message);
    child.stdin.write(`${JSON.stringify(message)}\n`);
  }

  /** Debug: stdin / stdout воркера, лише поки діє сесія саме для воркера (стан іде часто). */
  private _record(direction: 'in' | 'out', message: ServerToWorkerMessage | WorkerToServerMessage) {
    if (!this._debug.isOn('worker')) return;
    const meta = messageMeta(message);
    this._debug.record({ client: 'worker', channel: 'ipc', direction, kind: 'message', name: meta.type, correlationId: meta.correlationId, payload: message });
  }

  private _retry() {
    setTimeout(() => this.start(), RESTART_MS).unref();
  }

  private _failPending(error: string) {
    for (const [id, pending] of this._pending) {
      clearTimeout(pending.timer);
      pending.resolve({ id, ok: false, error });
    }
    this._pending.clear();
  }

  private _handleLine(line: string) {
    let message: WorkerToServerMessage;
    try {
      message = JSON.parse(line) as WorkerToServerMessage;
    } catch {
      this._logger.warn(`bad line from worker: ${line.slice(0, 200)}`);
      return;
    }
    this._record('in', message);
    switch (message.type) {
      case 'hello':
        this._workerReady = true;
        this._logger.log(`worker ${message.data.version} started, pid ${message.data.pid}`);
        for (const config of this._pluginConfigs.values()) this._write({ type: 'plugin.config', data: config });
        this.started$.next({ ...message.data, pending: message.data.pending ?? [] });
        return;
      case 'guard.leases':
        this._guardLeases = message.data.leases;
        return;
      case 'guard.change':
        this.guardChanges$.next(message.data);
        return;
      case 'guard.state':
        this._guardLeases = message.data.leases ?? [];
        if (this._guardLeases.length) this._write({ type: 'guard.ping', data: {} });
        this.guardState$.next(message.data);
        return;
      case 'guardEvent':
        this.guardEvents$.next(message.data);
        return;
      case 'notice':
        this.notices$.next(message.data);
        return;
      case 'proximity':
        this.proximity$.next(message.data);
        return;
      case 'memory':
        this.memory$.next(message.data);
        return;
      case 'memory.fast':
        this.memoryFast$.next(message.data);
        return;
      case 'plugin.status': {
        const statuses = new Map(this.pluginStatus$.value);
        statuses.set(message.data.id, message.data);
        this.pluginStatus$.next(statuses);
        const { id, state, version, error } = message.data;
        const text = `plugin ${id}: ${state}${version ? ` (${version})` : ''}${error ? `: ${error}` : ''}`;
        if (state === 'crashed') this._logger.warn(text);
        else this._logger.log(text);
        return;
      }
      case 'plugin.error':
        this._logger.warn(`plugin ${message.data.id}: ${message.data.error}`);
        return;
      case 'traffic':
        this.traffic$.next(message.data);
        return;
      case 'cpu':
        this.cpu$.next(message.data);
        return;
      case 'state':
        this.state$.next(message.data);
        return;
      case 'result': {
        const pending = this._pending.get(message.data.id);
        if (!pending) return;
        clearTimeout(pending.timer);
        this._pending.delete(message.data.id);
        pending.resolve(message.data);
        return;
      }
      default: {
        // Новіший воркер може слати звіти, яких цей сервер ще не знає: пропускаємо, не падаємо.
        const type = String((message as { type?: unknown }).type);
        if (!this._unknownTypes.has(type)) {
          this._unknownTypes.add(type);
          this._logger.warn(`worker sent an unknown report "${type}": ignored until the server knows it`);
        }
      }
    }
  }
}
