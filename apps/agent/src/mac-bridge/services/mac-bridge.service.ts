import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { createInterface } from 'node:readline';
import { randomUUID } from 'node:crypto';
import { BehaviorSubject, Subject } from 'rxjs';
import type {
  ProximityReport,
  AgentToMacMessage,
  ChartTick,
  SettingValue,
  UiEvent,
  UiLayoutRequest,
  UiDataGet,
  UiDataReply,
  UiDataNotModified,
  UiDataStale,
  UiDataWatch,
  UiDataUnwatch,
  UiPageLayout,
  UiLayoutUpdated,
  UiShell,
  CommandRequest,
  PermissionsSnapshot,
  WorkerAction,
  WorkerState,
  MacState,
  MacToAgentMessage,
  SessionSource,
  SleepTimerEvent,
  DevicesSnapshot,
  SecretsSnapshot,
  ServerCharts,
  ServerChartsTick,
  StatsPeriod,
  WebhookAction,
  WebhookInfo,
} from '@macontrol/contracts';
import { WORKER_ACTIONS } from '@macontrol/contracts';
import { AGENT_CONFIG, AgentConfig } from '../../config/agent-config';
import { MacWorkerService } from '../../mac-worker/mac-worker.service';
import { MacAppChannelService } from './mac-app-channel.service';
import { writeProtocolLine } from './protocol-stdout';

type SessionMessage = Extract<MacToAgentMessage, { type: 'session' }>['data'];
type LogMessage = Extract<MacToAgentMessage, { type: 'log' }>['data'];
type DevicesRequest = Extract<MacToAgentMessage, { type: 'devices' }>['data'];
/** Що з `_send` іде аппці на сокеті (standalone); стейт і тости — окремо, `sendLive`. */
const SOCKET_TYPES: ReadonlySet<AgentToMacMessage['type']> = new Set(['shell', 'layout.page', 'layout.notModified', 'layout.notFound', 'layout.updated', 'data.value', 'data.notModified', 'data.stale']);

/** Поля сесій у стані Mac. */
export type MacSessionFields = Pick<MacState, 'active' | 'until' | 'startedAt' | 'duration' | 'sleepStartedAt' | 'sleepAt'>;

export interface ServerCommand {
  command: CommandRequest;
  source: SessionSource;
}

/**
 * Що сервер приймає від аппки-клієнта. `log` — її власні рядки журналу (збережено ключі, видано дозвіл).
 * Wi-Fi і Bluetooth дає воркер. `proximity` і `wifi` від аппки лишаються лише для старої аппки (archive/mac-old),
 * поки вона ще клієнт зі своїм старим воркером: беремо їх, тільки коли воркер сам цього не дає.
 * TODO(cutover): прибрати разом зі старою аппкою.
 */
const CLIENT_TYPES: ReadonlySet<MacToAgentMessage['type']> = new Set([
  'event',
  'layout.get',
  'data.get',
  'data.watch',
  'data.unwatch',
  'state.get',
  'log',
  'devices',
  'relayEnv',
  'envify',
  'webhooks',
  'serverCharts',
  'proximity',
  'wifi',
]);

const NO_SESSIONS: MacSessionFields = { active: false, until: null, startedAt: null, duration: null, sleepStartedAt: null, sleepAt: null };
/** Версії аппки без аппки немає. */
const STANDALONE_APP_VERSION = 'без аппки';

/** Mac вважається офлайн, якщо стан не приходив довше за цей час. */
const STATE_STALE_MS = 30_000;

/**
 * Канал з Mac: інші модулі підписуються на потоки і шлють команди сюди, а не в сам транспорт.
 * Транспортів два. Старий: сервер — підпроцес Mac-аппки, JSON-рядки через stdin / stdout.
 * Новий (`standalone`): сервер працює сам, стан і системні дії йдуть через воркер (MacWorkerService),
 * а stdin / stdout протоколом не є.
 */
@Injectable()
export class MacBridgeService implements OnModuleInit {
  private readonly _logger = new Logger(MacBridgeService.name);
  readonly state$ = new BehaviorSubject<MacState | null>(null);
  readonly sessions$ = new Subject<SessionMessage>();
  readonly sleepTimers$ = new Subject<SleepTimerEvent>();
  readonly logs$ = new Subject<LogMessage>();
  /** Натискання в SwiftUI-рендерері Mac-аппки. */
  readonly events$ = new Subject<UiEvent>();
  /** Аппка відкрила сторінку (`layout.get`). */
  readonly layoutRequests$ = new Subject<UiLayoutRequest>();
  /** Аппка просить значення джерела даних (`data.get`). */
  readonly dataRequests$ = new Subject<UiDataGet>();
  /** Аппка підписалась / відписалась від джерел видимих вузлів. */
  readonly dataWatch$ = new Subject<UiDataWatch>();
  readonly dataUnwatch$ = new Subject<UiDataUnwatch>();
  /** Аппка просить повний стейт (`state.get`): щойно підключилась або побачила пропуск `rev`. */
  readonly stateRequests$ = new Subject<void>();
  /** Лише standalone: новий клієнт на сокеті; функція пише лише йому. */
  readonly appConnected$ = new Subject<(message: AgentToMacMessage) => void>();
  /** Запити сторінки «Пристрої» Mac-аппки. */
  readonly devices$ = new Subject<DevicesRequest>();
  /** Модалка вебхука: зберегти, увімкнути, вимкнути, прибрати. */
  readonly webhooks$ = new Subject<WebhookAction>();
  /** Аппка переписала secrets.env (або старий relay.env). */
  readonly relayEnvReload$ = new Subject<void>();
  /** Аппка переписала envify.env або натиснула «Оновити». */
  readonly envifyReload$ = new Subject<void>();
  /** Bluetooth-пристрої поруч від аппки (кожні кілька секунд, поки ввімкнено «Поруч»). */
  readonly proximity$ = new Subject<ProximityReport>();
  /** Сторінка «Сервер» відкрилась або змінився період графіків. */
  readonly serverCharts$ = new Subject<{ period: StatsPeriod }>();
  private _stateAt = 0;
  /**
   * Лише standalone: дії, які не є примітивом воркера (сесії, налаштування). Їх виконує MacSessionsService.
   * Зі старим транспортом вони йдуть в аппку.
   */
  readonly serverCommands$ = new Subject<ServerCommand>();
  private _workerState: WorkerState | null = null;
  private _sessionFields: MacSessionFields = NO_SESSIONS;
  /** Назва Wi-Fi від старої аппки-клієнта: лише коли воркер її не бачить (див. CLIENT_TYPES). */
  private _clientSsid: string | null = null;
  /** Воркер сам сканує Bluetooth: звіти старої аппки тоді не беремо. */
  private _workerProximity = false;

  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _worker: MacWorkerService,
    private readonly _app: MacAppChannelService,
  ) {}

  onModuleInit() {
    if (this._config.standalone) {
      this._worker.state$.subscribe((state) => {
        this._workerState = state;
        if (state) this._emitState();
      });
      this._worker.proximity$.subscribe((report) => {
        this._workerProximity = true;
        this.proximity$.next(report);
      });
      this._app.lines$.subscribe((line) => this._handleLine(line, CLIENT_TYPES));
      this._app.empty$.subscribe(() => (this._clientSsid = null));
      this._app.connected$.subscribe((write) => this.appConnected$.next(write));
      this._worker.start();
      this._app.start();
      return;
    }
    const lines = createInterface({ input: process.stdin });
    lines.on('line', (line) => this._handleLine(line));
    // Mac-аппка закрилась: агенту більше нема кому служити. SIGTERM, а не process.exit: так спрацюють
    // shutdown-хуки (enableShutdownHooks), зокрема останній flush статистики.
    lines.on('close', () => {
      this._logger.log('stdin closed, exiting');
      process.kill(process.pid, 'SIGTERM');
    });
  }

  get state(): MacState | null {
    return Date.now() - this._stateAt < STATE_STALE_MS ? this.state$.value : null;
  }

  sendReady(port: number) {
    this._send({ type: 'ready', data: { port } });
  }

  sendCommand(command: CommandRequest, source: SessionSource): string {
    const id = randomUUID();
    if (this._config.standalone) this._runOnWorker(command, source);
    else this._send({ type: 'command', data: { ...command, id, source } });
    return id;
  }

  sendShell(shell: UiShell) {
    this._send({ type: 'shell', data: shell });
  }

  sendPage(page: UiPageLayout) {
    this._send({ type: 'layout.page', data: page });
  }

  sendPageNotModified(pageId: string, rev: string) {
    this._send({ type: 'layout.notModified', data: { pageId, rev } });
  }

  /** Структура відкритої сторінки змінилась: клієнт тягне її `layout.get` (сам, якщо `auto`, або по кліку). */
  sendLayoutUpdated(updated: UiLayoutUpdated) {
    this._send({ type: 'layout.updated', data: updated });
  }

  /** Відповідь на `data.get`: значення джерела. */
  sendDataValue(reply: UiDataReply) {
    this._send({ type: 'data.value', data: reply });
  }

  sendDataNotModified(reply: UiDataNotModified) {
    this._send({ type: 'data.notModified', data: reply });
  }

  /** Джерело змінилось: аппка, підписана на нього, перезапитує `data.get`. */
  sendDataStale(stale: UiDataStale) {
    this._send({ type: 'data.stale', data: stale });
  }

  sendPageNotFound(pageId: string) {
    this._send({ type: 'layout.notFound', data: { pageId } });
  }

  /**
   * Стейт і тости лише аппці-клієнту на сокеті (standalone): стара аппка (stdin / stdout, archive/mac-old) їх не знає.
   */
  sendLive(message: Extract<AgentToMacMessage, { type: 'state.full' | 'state.patch' | 'notify' }>) {
    if (this._config.standalone) this._app.send(message);
  }

  sendSettings(settings: Record<string, SettingValue>) {
    this._send({ type: 'settings', data: settings });
  }

  sendDevices(snapshot: DevicesSnapshot) {
    this._send({ type: 'devices', data: snapshot });
  }

  sendServerCharts(charts: ServerCharts) {
    this._send({ type: 'serverCharts', data: charts });
  }

  sendServerChartsTick(tick: ServerChartsTick) {
    this._send({ type: 'serverChartsTick', data: tick });
  }

  sendChartTick(tick: ChartTick) {
    this._send({ type: 'chartTick', data: tick });
  }

  sendWebhooks(webhooks: WebhookInfo[]) {
    this._send({ type: 'webhooks', data: { webhooks } });
  }

  sendPermissions(snapshot: PermissionsSnapshot) {
    this._send({ type: 'permissions', data: snapshot });
  }

  sendSecrets(snapshot: SecretsSnapshot) {
    this._send({ type: 'secrets', data: snapshot });
  }

  private _send(message: AgentToMacMessage) {
    // Аппка тут клієнт на сокеті і читає лише індекс роутів, відповіді на `layout.get` і подію оновлення; решту
    // (стан Mac, налаштування, пристрої…) вона бере зі стейту. Старі типи йдуть лише старій аппці через stdout.
    if (this._config.standalone) {
      if (SOCKET_TYPES.has(message.type)) this._app.send(message);
      return;
    }
    writeProtocolLine(message);
  }

  /** Лише standalone: сесії веде сервер і кладе їх поля в стан Mac. Стан одразу йде підписникам. */
  setSessionFields(fields: MacSessionFields) {
    this._sessionFields = fields;
    this._emitState();
  }

  private _emitState() {
    const worker = this._workerState;
    if (!worker) return;
    this._stateAt = Date.now();
    const state: MacState = { ...worker, ...this._sessionFields, ssid: worker.ssid ?? this._clientSsid, appVersion: STANDALONE_APP_VERSION };
    this.state$.next(state);
  }

  /** Примітиви виконує воркер, решту (сесії, налаштування) — сервер. */
  private _runOnWorker(command: CommandRequest, source: SessionSource) {
    if (!isWorkerAction(command.action)) {
      this.serverCommands$.next({ command, source });
      return;
    }
    const value = typeof command.value === 'string' ? undefined : command.value;
    void this._worker.run(command.action, value).then((result) => {
      if (result.ok) return;
      const text = `Воркер не виконав «${command.action}»: ${result.error ?? 'невідома помилка'}`;
      this._logger.warn(text);
      this.logs$.next({ at: new Date().toISOString(), text });
    });
  }

  /** `allowed` — які типи приймаємо: від аппки-клієнта лише натискання й запити, не стан і не сесії. */
  private _handleLine(line: string, allowed?: ReadonlySet<MacToAgentMessage['type']>) {
    if (!line.trim()) return;
    let message: MacToAgentMessage;
    try {
      message = JSON.parse(line) as MacToAgentMessage;
    } catch {
      this._logger.warn(`bad line from Mac: ${line.slice(0, 200)}`);
      return;
    }
    if (!isWellFormed(message)) {
      this._logger.warn(`malformed message from Mac: ${line.slice(0, 200)}`);
      return;
    }
    if (allowed && !allowed.has(message.type)) return;
    switch (message.type) {
      case 'wifi':
        if (this._clientSsid === message.data.ssid) return;
        this._clientSsid = message.data.ssid;
        this._emitState();
        return;
      case 'state':
        this._stateAt = Date.now();
        this.state$.next(message.data);
        return;
      case 'session':
        this.sessions$.next(message.data);
        return;
      case 'sleepTimer':
        this.sleepTimers$.next(message.data);
        return;
      case 'log':
        this.logs$.next(message.data);
        return;
      case 'event':
        this.events$.next(message.data);
        return;
      case 'layout.get':
        this.layoutRequests$.next(message.data);
        return;
      case 'data.get':
        this.dataRequests$.next(message.data);
        return;
      case 'data.watch':
        this.dataWatch$.next(message.data);
        return;
      case 'data.unwatch':
        this.dataUnwatch$.next(message.data);
        return;
      case 'state.get':
        this.stateRequests$.next();
        return;
      case 'devices':
        this.devices$.next(message.data);
        return;
      case 'relayEnv':
        this.relayEnvReload$.next();
        return;
      case 'envify':
        this.envifyReload$.next();
        return;
      case 'proximity':
        if (allowed && this._workerProximity) return;
        this.proximity$.next(message.data);
        return;
      case 'webhooks':
        this.webhooks$.next(message.data);
        return;
      case 'serverCharts':
        this.serverCharts$.next(message.data);
        return;
    }
  }
}

/** Типи без `data`: решта несе обʼєкт у `data`. */
const DATALESS_TYPES: ReadonlySet<string> = new Set(['state.get', 'relayEnv', 'envify']);

/**
 * Рядок із сокета чи stdin — чужий ввід: один кривий рядок не має валити сервер. Перевіряємо форму конверта
 * (`type` рядком, `data` обʼєктом там, де він є) і обовʼязковий `pageId` для `layout.get`.
 */
function isWellFormed(message: unknown): message is MacToAgentMessage {
  if (!message || typeof message !== 'object') return false;
  const { type, data } = message as { type?: unknown; data?: unknown };
  if (typeof type !== 'string') return false;
  if (DATALESS_TYPES.has(type)) return true;
  if (!data || typeof data !== 'object') return false;
  if (type === 'layout.get') return typeof (data as { pageId?: unknown }).pageId === 'string';
  if (type === 'data.get') return typeof (data as { source?: unknown }).source === 'string';
  if (type === 'data.watch' || type === 'data.unwatch') return Array.isArray((data as { sources?: unknown }).sources);
  return true;
}

/**
 * Лише сервер: сканування Bluetooth вмикає ProximityListener, запит дозволу macOS — сторінка «Дозволи»
 * (дія `permissions.requestAccess`, тільки з аппки на Mac). Клієнт їх напряму не замовляє.
 */
const SERVER_ONLY_WORKER_ACTIONS: readonly WorkerAction[] = ['bluetoothScan', 'requestAccess'];
const CLIENT_WORKER_ACTIONS: readonly WorkerAction[] = WORKER_ACTIONS.filter((action) => !SERVER_ONLY_WORKER_ACTIONS.includes(action));

/** Дії клієнтів, які є примітивом воркера; решту (сесії, налаштування) виконує сервер. */
function isWorkerAction(action: CommandRequest['action']): action is CommandRequest['action'] & WorkerAction {
  return (CLIENT_WORKER_ACTIONS as readonly string[]).includes(action);
}
