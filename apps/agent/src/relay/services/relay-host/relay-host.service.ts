import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { io, type Socket } from 'socket.io-client';
import type { RelayHostBroadcast, RelayHostReply } from '@macontrol/contracts';
import { BotJournalService } from '../../../bot-journal';
import { AGENT_CONFIG, type AgentConfig } from '../../../config/agent-config';
import { DebugRecorderService, isAuthRoute, messageKind, messageMeta, redactHeaders } from '../../../debug';
import { StatGranularity } from '@macontrol/contracts';
import { StatsService } from '../../../stats';
import { AppSecretsService } from '../../../secrets';
import { WebhooksService, webhookStatSeries } from '../../../webhooks';
import { MacBridgeService } from '../../../mac-bridge/services/mac-bridge.service';
import { isUiEvent } from '../../../modules/helpers/is-ui-event';
import { ModulesService } from '../../../modules/modules.service';
import { ModuleEventsService } from '../../../common/events/module-events.service';
import { ModuleNotifyEvent } from '../../../common/events/module-notify.event';
import { isRemoteAllowed } from '../../../modules/bot/constants/remote-access';
import { RELAY_MAX_PAYLOAD_BYTES, RELAY_RETRY_MS } from '../../constants/relay-limits';
import { RELAY_METRICS } from '../../constants/relay-metrics';
import { RELAY_PROXY_ID } from '../../constants/relay-proxy';
import { buildRelayLimits, type RelayLimitsOverride } from '../../helpers/build-relay-limits';
import { RelayStateService } from '../../state/relay-state.service';
import { verifyViewerTicket } from '../../helpers/verify-viewer-ticket';
import type { RelayEnv } from '../../types/relay-env.types';
import { UsedTickets } from './used-tickets';
import { PairingService } from '../../../devices/services/pairing.service';
import { parseDeviceViewerSub } from '../../helpers/device-viewer-sub';
import { RelayRequestService, type RelayHttpRequest } from '../relay-request';

/** Конверт webhooxy: від сервера `{ statusCode, message, data, meta? }`, від клієнта `{ data }`. */
interface ServerEnvelope<T> {
  statusCode: number;
  message: string;
  data: T;
  meta?: { from?: string; source?: { override?: boolean } };
}
type Ack = (reply: { data: unknown }) => void;

interface AuthorizeData {
  viewerId: string;
  token: string;
  headers?: Record<string, string | undefined>;
}

/**
 * Host кімнати relay у webhooxy (docs/relay-contract.md): пускає viewer-ів за квитком Web UI,
 * виконує їхні події через ModulesService і після змін розсилає `rev` індексу й сторінок (viewer перечитує своє).
 */
@Injectable()
export class RelayHostService implements OnModuleInit, OnModuleDestroy {
  private readonly _logger = new Logger(RelayHostService.name);
  private readonly _used = new UsedTickets();
  /** Viewer-и, яких уже вигнали за відкликаний пристрій: список сесій зберігає й тих, хто пішов. */
  private readonly _kicked = new Set<string>();
  private _env: RelayEnv | null = null;
  /** Вебхук relay, з якого взято DEST і room: його scope у лічильниках. */
  private _webhookId: number | null = null;
  private _socket?: Socket;
  private _retry?: NodeJS.Timeout;
  private _lastRevs = '';
  private _maxPayloadBytes = RELAY_MAX_PAYLOAD_BYTES;

  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _modules: ModulesService,
    private readonly _state: RelayStateService,
    private readonly _journal: BotJournalService,
    private readonly _events: ModuleEventsService,
    private readonly _secrets: AppSecretsService,
    private readonly _webhooks: WebhooksService,
    private readonly _stats: StatsService,
    private readonly _bridge: MacBridgeService,
    private readonly _requests: RelayRequestService,
    private readonly _pairing: PairingService,
    private readonly _debug: DebugRecorderService,
  ) {}

  get isOnline(): boolean {
    return this._socket?.connected ?? false;
  }

  onModuleInit() {
    this._readEnv();
    this.syncEnabled();
  }

  /**
   * Змінились секрети (secrets.env, Envify) або вебхук relay: нові ключі діють одразу. Кімната перепідключається,
   * лише якщо ключі справді змінились (оновлення Envify з тими самими значеннями не рве сесії viewer-ів).
   */
  reloadEnv() {
    const before = JSON.stringify(this._env);
    this._readEnv();
    if (JSON.stringify(this._env) !== before) {
      this._stop();
      this.syncEnabled();
    }
    // Статус міг не змінитись (off → off), а «Підключення» змінилось.
    this._modules.dataChanged$.next();
  }

  /** DEST, workspace і room — з увімкненого вебхука `relay`; токен воркспейсу й ключ JWT — глобальні секрети. */
  private _readEnv() {
    const webhook = this._webhooks.findActive('relay');
    const workspaceToken = this._secrets.get('workspaceToken');
    const ticketKey = this._secrets.get('jwtKey');
    const room = webhook?.config.room;
    this._webhookId = webhook?.id ?? null;
    this._env =
      webhook && room && workspaceToken && ticketKey ? { workspaceToken, ticketKey, destId: webhook.destId, workspace: webhook.workspace, room } : null;
    // Relay потребує лише ключ воркспейсу і JWT; пароль Web UI до нього не стосується.
    const secrets = [
      ...(workspaceToken ? [] : ['WEBHOOXY_WORKSPACE_TOKEN']),
      ...(ticketKey ? [] : ['MACONTROL_JWT_KEY']),
    ];
    const missing = [...secrets, ...(webhook ? [] : ['вебхук relay'])];
    this._state.setConnection({ stage: this._config.stage, url: this._config.webhooxyUrl, missing });
  }

  /** Подія вебхука relay: картки читають день, графіки — годину й хвилину. */
  private _track(metric: string) {
    if (this._webhookId === null) return;
    this._stats.increment({
      ...webhookStatSeries(this._webhookId),
      granularities: [StatGranularity.MINUTE, StatGranularity.HOUR, StatGranularity.DAY],
      metrics: { [metric]: { count: 1 } },
    });
  }

  onModuleDestroy() {
    this._stop();
  }

  /** Кімната потрібна, лише коли модуль увімкнено (`relay.enabled`, Mac або Telegram) і на Огляді Агента ввімкнено «Webhooxy». */
  syncEnabled() {
    const ctx = this._modules.context('relay');
    this.setEnabled(ctx.setting<boolean>('enabled') && isRemoteAllowed(ctx, 'webhooxy'));
  }

  /** Підключає або відпускає кімнату. */
  setEnabled(enabled: boolean) {
    if (!enabled || !this._config.webhooxy) {
      this._stop();
      this._setStatus('off');
      return;
    }
    if (!this._env || !this._config.webhooxyUrl) {
      this._setStatus('unconfigured', 'Немає вебхука relay, секретів або Webhooxy для цього stage');
      return;
    }
    if (this._socket) return;
    this._setStatus('connecting');
    this._connect(this._config.webhooxyUrl, this._env);
  }

  /** Select лімітів змінився: `relay:limits` повністю замінює override, тож шлемо всі поля разом. */
  async applyLimits() {
    if (!this.isOnline) return;
    this._recordOut('relay:limits', 'message', this._limits());
    const reply = (await this._socket!.emitWithAck('relay:limits', { data: this._limits() })) as ServerEnvelope<Record<string, unknown> | null>;
    if (reply.statusCode === 200 && reply.data) {
      this._onEffectiveLimits(reply);
      return;
    }
    const error = `${reply.statusCode} ${reply.message}`;
    this._logger.warn(`Relay limits rejected: ${error}`);
    this._track(RELAY_METRICS.errors);
    this._state.setLimits({ error });
    this._modules.dataChanged$.next();
    this._events.notify(new ModuleNotifyEvent({ source: 'relay', type: 'limits', title: '⚠️ Webhooxy не прийняв ліміти', fields: { error } }));
  }

  /** Розсилає авторизованим viewer-ам `rev` індексу й сторінок, якщо щось змінилось; сторінки вони беруть самі. */
  async broadcastRevs() {
    if (!this.isOnline) return;
    const { shell, pages } = await this._modules.buildAll('all');
    const data: RelayHostBroadcast = { type: 'revs', shell: shell.rev, pages: Object.fromEntries(pages.map((page) => [page.id, page.rev])) };
    const fingerprint = JSON.stringify(data);
    if (fingerprint === this._lastRevs) return;
    if (!this._fits(data)) return;
    this._recordOut('relay:broadcast', 'layout.stale', data);
    const reply = (await this._socket!.emitWithAck('relay:broadcast', { data })) as ServerEnvelope<unknown>;
    if (reply.statusCode === 200) this._lastRevs = fingerprint;
    else {
      this._logger.warn(`Broadcast rejected: ${reply.statusCode} ${reply.message}`);
      this._track(RELAY_METRICS.errors);
    }
  }

  private _connect(url: string, env: RelayEnv) {
    const allowedOrigins = [...this._config.dashboardOrigins, this._config.corsOrigin].filter((origin): origin is string => !!origin);
    const socket = io(`${url}/relay`, {
      transports: ['websocket'],
      auth: {
        token: env.workspaceToken,
        destId: env.destId,
        relay: { allowedOrigins, ...this._limits() },
      },
      query: { mt_workspace: env.workspace },
    });
    this._socket = socket;

    socket.on('connect', () => {
      this._lastRevs = '';
      this._logger.log(`Relay host online (${this._config.stage})`);
      this._track(RELAY_METRICS.connects);
      this._setStatus('online');
    });
    socket.on('connect_error', (error) => this._onConnectError(socket, error));
    socket.on('disconnect', (reason) => {
      // Новий host витіснив нас: не боремося за кімнату в циклі.
      if (reason === 'io client disconnect') return;
      if (reason === 'io server disconnect') {
        this._logger.warn('Relay host evicted by another host; staying offline');
        this._setStatus('evicted');
        return;
      }
      this._logger.warn(`Relay host disconnected: ${reason}`);
      this._setStatus('offline', reason);
    });
    socket.on('relay:limits:effective', (envelope: ServerEnvelope<Record<string, unknown> | null>) => this._onEffectiveLimits(envelope));
    // Дані viewer-а не перевірені: виняток у слухачі socket.io поклав би весь агент, тож завжди відповідаємо в ack.
    socket.on('relay:authorize', (envelope: ServerEnvelope<AuthorizeData> | undefined, ack: Ack) => {
      if (typeof ack !== 'function') return;
      // Квиток viewer-а — секрет: у журнал лише сам факт і рішення.
      if (this._debug.isOn('web')) this._debug.record({ client: 'web', channel: 'webhooxy', direction: 'in', kind: 'request', name: 'relay:authorize', omitPayload: true });
      try {
        ack({ data: this._authorize(envelope?.data, env) });
      } catch (error) {
        this._logger.warn(`Relay authorize failed: ${(error as Error).message}`);
        ack({ data: { allow: false } });
      }
    });
    // HTTP-тунель від проксі Web UI: сполучення пристрою і квиток на сокет.
    socket.on('relay:request', (envelope: ServerEnvelope<RelayHttpRequest> | undefined, ack: Ack) => {
      if (typeof ack !== 'function') return;
      try {
        const request = envelope?.data;
        const startedAt = Date.now();
        const recorded = this._recordRequest(request);
        const reply = this._requests.handle(request, env);
        if (recorded) this._recordReply(request!, reply, startedAt);
        ack({ data: reply });
      } catch (error) {
        this._logger.warn(`Relay request failed: ${(error as Error).message}`);
        ack({ data: { statusCode: 500, body: { ok: false, error: { code: 'INTERNAL', message: 'Internal error' } } } });
      }
    });
    socket.on('relay:message', (envelope: ServerEnvelope<unknown> | undefined, ack: Ack) => {
      if (typeof ack !== 'function') return;
      this._track(RELAY_METRICS.messages);
      const startedAt = Date.now();
      const meta = messageMeta(envelope?.data);
      const recorded = this._debug.isOn('web');
      if (recorded) this._debug.record({ client: 'web', channel: 'webhooxy', direction: 'in', kind: messageKind(meta.type), name: `relay:message ${meta.type}`, correlationId: meta.correlationId, payload: envelope?.data });
      void this._handle(envelope?.data)
        .catch((): RelayHostReply => ({ type: 'error', message: 'Internal error' }))
        .then((data) => {
          if (recorded) {
            const reply = messageMeta(data);
            this._debug.record({ client: 'web', channel: 'webhooxy', direction: 'out', kind: messageKind(reply.type), name: `relay:message ${reply.type}`, correlationId: meta.correlationId, durationMs: Date.now() - startedAt, payload: data });
          }
          ack({ data });
        });
    });
  }

  /** Debug: що агент шле в кімнату webhooxy. Транспорт не змінюється: лише запис поруч із відправкою. */
  private _recordOut(name: string, kind: 'layout.stale' | 'message', payload: unknown) {
    if (this._debug.isOn('web')) this._debug.record({ client: 'web', channel: 'webhooxy', direction: 'out', kind, name, payload });
  }

  /** Debug: HTTP-тунель від проксі Web UI. Тіла маршрутів входу й сполучення не пишемо, заголовки — без секретів. */
  private _recordRequest(request: RelayHttpRequest | undefined): boolean {
    if (!request || !this._debug.isOn('web')) return false;
    const correlationId = typeof request.headers?.['x-request-id'] === 'string' ? request.headers['x-request-id'] : null;
    this._debug.record({
      client: 'web',
      channel: 'webhooxy',
      direction: 'in',
      kind: 'request',
      name: `${request.method} ${request.path}`,
      correlationId,
      omitPayload: isAuthRoute(request.path),
      payload: { query: request.query, headers: redactHeaders(request.headers ?? {}), body: request.body },
    });
    return true;
  }

  private _recordReply(request: RelayHttpRequest, reply: { statusCode?: number; body?: unknown }, startedAt: number) {
    this._debug.record({
      client: 'web',
      channel: 'webhooxy',
      direction: 'out',
      kind: 'response',
      name: `${request.method} ${request.path}`,
      correlationId: typeof request.headers?.['x-request-id'] === 'string' ? request.headers['x-request-id'] : null,
      status: reply.statusCode ?? null,
      durationMs: Date.now() - startedAt,
      omitPayload: isAuthRoute(request.path),
      payload: reply.body,
    });
  }

  /** Відмову middleware socket.io сам не повторює: RATE_LIMITED пробуємо пізніше, решту лишаємо. */
  private _onConnectError(socket: Socket, error: Error) {
    if (socket.active) {
      this._setStatus('offline', error.message);
      return;
    }
    this._logger.warn(`Relay handshake refused: ${error.message}`);
    this._setStatus('refused', error.message);
    if (error.message === 'RATE_LIMITED' || error.message === 'ROOM_FULL') {
      this._retry = setTimeout(() => socket.connect(), RELAY_RETRY_MS);
    }
  }

  private _authorize(data: AuthorizeData | undefined, env: RelayEnv): { allow: boolean; sub?: string } {
    if (!data || typeof data !== 'object' || typeof data.viewerId !== 'string') return this._deny('?', 'malformed request');
    const origin = typeof data.headers?.origin === 'string' ? data.headers.origin : undefined;
    const allowedOrigins = [...this._config.dashboardOrigins, this._config.corsOrigin];
    if (origin && !allowedOrigins.includes(origin)) return this._deny(data.viewerId, `origin ${origin}`);
    const check = verifyViewerTicket(data.token, env.ticketKey, env.room);
    if (!check.ok) return this._deny(data.viewerId, check.reason);
    if (!this._used.claim(check.claims.jti, check.claims.exp)) return this._deny(data.viewerId, 'ticket reused');
    const deviceId = parseDeviceViewerSub(check.claims.sub);
    if (deviceId !== null && !this._pairing.deviceExists(deviceId)) return this._deny(data.viewerId, 'device revoked');
    this._logger.log(`Viewer ${data.viewerId} allowed (${check.claims.sub})`);
    this._track(RELAY_METRICS.viewerAllowed);
    this._state.addViewer({
      viewerId: data.viewerId,
      sub: check.claims.sub,
      origin: origin ?? null,
      userAgent: data.headers?.['user-agent'] ?? null,
      // Кожен viewer relay приходить через webhooxy; заголовок від viewer-а підробний, тож не читаємо його.
      proxy: RELAY_PROXY_ID,
      authorizedAt: new Date().toISOString(),
    });
    this._modules.dataChanged$.next();
    return { allow: true, sub: check.claims.sub };
  }

  /** Пристрій відкликали на Mac: його живі сесії relay виганяємо одразу, не чекаючи кінця квитка. */
  async kickRevokedDevices() {
    if (!this.isOnline) return;
    for (const viewer of this._state.state.viewers) {
      const deviceId = parseDeviceViewerSub(viewer.sub);
      if (deviceId === null || this._kicked.has(viewer.viewerId) || this._pairing.deviceExists(deviceId)) continue;
      this._kicked.add(viewer.viewerId);
      this._recordOut('relay:kick', 'message', { viewerId: viewer.viewerId });
      const reply = (await this._socket!.emitWithAck('relay:kick', { data: { viewerId: viewer.viewerId } })) as ServerEnvelope<unknown>;
      this._logger.log(`Kick viewer ${viewer.viewerId} (device ${deviceId} revoked): ${reply.statusCode}`);
    }
  }

  private _stop() {
    clearTimeout(this._retry);
    this._socket?.removeAllListeners();
    this._socket?.disconnect();
    this._socket = undefined;
  }

  private _setStatus(...args: Parameters<RelayStateService['setStatus']>) {
    const before = this._state.state;
    this._state.setStatus(...args);
    if (this._state.state !== before) this._modules.dataChanged$.next();
  }

  /** Поля override з select-ів Webhooxy; handshake і `relay:limits` беруть одне й те саме. */
  private _limits(): RelayLimitsOverride {
    const ctx = this._modules.context('relay');
    return buildRelayLimits((key) => ctx.setting<number | 'default' | null>(key));
  }

  private _onEffectiveLimits(envelope: ServerEnvelope<Record<string, unknown> | null>) {
    const effective = envelope.data;
    if (!effective) return;
    const maxPayloadBytes = effective.maxPayloadBytes;
    this._maxPayloadBytes = typeof maxPayloadBytes === 'number' ? maxPayloadBytes : RELAY_MAX_PAYLOAD_BYTES;
    this._state.setLimits({ effective, override: envelope.meta?.source?.override ?? false, error: null });
    this._modules.dataChanged$.next();
  }

  private _deny(viewerId: string, reason: string) {
    this._logger.warn(`Viewer ${viewerId} denied: ${reason}`);
    this._track(RELAY_METRICS.viewerDenied);
    this._events.notify(new ModuleNotifyEvent({ source: 'relay', type: 'denied', title: '🚫 Viewer-а не пущено', fields: { viewerId, reason } }));
    return { allow: false };
  }

  private async _handle(data: unknown): Promise<RelayHostReply> {
    const message = data as { type?: unknown; event?: unknown; pageId?: unknown } | null;
    try {
      switch (message?.type) {
        case 'ping':
          return { type: 'pong' };
        case 'shell': {
          const reply: RelayHostReply = { type: 'shell', shell: await this._modules.buildShell('all') };
          return this._fits(reply) ? reply : { type: 'error', message: 'Shell too large for relay' };
        }
        case 'page': {
          const page = typeof message.pageId === 'string' ? await this._modules.buildPage(message.pageId, 'all') : null;
          if (!page) return { type: 'error', message: 'Unknown page' };
          const reply: RelayHostReply = { type: 'page', page };
          return this._fits(reply) ? reply : { type: 'error', message: 'Page too large for relay' };
        }
        case 'event':
          if (!isUiEvent(message.event)) return { type: 'error', message: 'Invalid UI event' };
          await this._modules.dispatch(message.event, 'web', { proxy: RELAY_PROXY_ID });
          void this.broadcastRevs();
          return { type: 'accepted' };
        default:
          return { type: 'error', message: 'Unknown relay message' };
      }
    } catch (error) {
      return { type: 'error', message: (error as Error).message };
    }
  }

  private _fits(data: RelayHostBroadcast | RelayHostReply): boolean {
    const size = Buffer.byteLength(JSON.stringify({ data }));
    if (size <= this._maxPayloadBytes) return true;
    this._logger.warn(`Relay ${data.type} is ${size} bytes, over maxPayloadBytes ${this._maxPayloadBytes}`);
    return false;
  }
}
