import { Inject, Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { BehaviorSubject, Subject } from 'rxjs';
import type {
  CpuReport,
  GuardEvent,
  MemoryReport,
  WorkerNotice,
  ProximityReport,
  ServerToWorkerMessage,
  TrafficReport,
  WorkerAction,
  WorkerGuard,
  WorkerHello,
  WorkerResult,
  WorkerState,
  WorkerToServerMessage,
} from '@macontrol/contracts';
import { AGENT_CONFIG, AgentConfig } from '../config/agent-config';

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
   * Воркер (пере)запустився: стан сканування в ньому скинуто, сервер має повторити свої запити. У `hello` — його кеш
   * охорони й непідтверджені події: сервер записує події, підтверджує їх і шле свій знімок.
   */
  readonly started$ = new Subject<WorkerHello>();
  /** Воркер сам завершив сесію за знімком охорони. Сервер записує подію і підтверджує `ackGuard`. */
  readonly guardEvents$ = new Subject<GuardEvent>();
  /** Дія чи спостереження воркера під час Awake: сервер пише журнал і Telegram. */
  readonly notices$ = new Subject<WorkerNotice>();
  /** Bluetooth-пристрої поруч, поки сервер увімкнув `bluetoothScan`. */
  readonly proximity$ = new Subject<ProximityReport>();
  /** Звіт про памʼять (модуль «Памʼять»): раз на `MEMORY_REPORT_INTERVAL_MS`. */
  readonly memory$ = new Subject<MemoryReport>();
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

  constructor(@Inject(AGENT_CONFIG) private readonly _config: AgentConfig) {}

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
      this.state$.next(null);
      this._failPending('worker exited');
      if (this._stopping) return;
      this._logger.warn(`worker exited with code ${code}, restarting`);
      this._retry();
    });
  }

  /** Виконати примітив. Не кидає: збій приходить як `ok: false`. */
  run(action: WorkerAction, value?: number | boolean, name?: string, timeoutMs = REQUEST_TIMEOUT_MS): Promise<WorkerResult> {
    const id = randomUUID();
    const child = this._process;
    if (!child) return Promise.resolve({ id, ok: false, error: 'worker is not running' });
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this._pending.delete(id);
        resolve({ id, ok: false, error: 'worker did not answer' });
      }, timeoutMs);
      this._pending.set(id, { resolve, timer });
      this._write({ type: 'request', data: { id, action, value, name } });
    });
  }

  /** Знімок охорони сесій. Без воркера не шле: після його `hello` сервер надішле знімок знову. */
  sendGuard(guard: WorkerGuard) {
    this._write({ type: 'guard', data: guard });
  }

  /** Подію записано: воркер прибирає її з кешу. */
  ackGuard(id: string) {
    this._write({ type: 'guardAck', data: { id } });
  }

  onApplicationShutdown() {
    this._stopping = true;
    // Закритий stdin — сигнал воркеру завершитись (з активною охороною він доохороняє сам, «сиротою»).
    this._process?.stdin.end();
  }

  private _write(message: ServerToWorkerMessage) {
    const child = this._process;
    if (!child || child.stdin.destroyed) return;
    child.stdin.write(`${JSON.stringify(message)}\n`);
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
    switch (message.type) {
      case 'hello':
        this._logger.log(`worker ${message.data.version} started, pid ${message.data.pid}`);
        // Старий воркер (до 0.3.0) не має охорони: hello без guard / pending.
        this.started$.next({ ...message.data, guard: message.data.guard ?? null, pending: message.data.pending ?? [] });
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
