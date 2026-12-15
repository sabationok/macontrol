import { Inject, Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { chmodSync, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { connect, createServer, type Server, type Socket } from 'node:net';
import { dirname } from 'node:path';
import { createInterface } from 'node:readline';
import { Subject } from 'rxjs';
import type { AgentToMacMessage } from '@macontrol/contracts';
import { AGENT_CONFIG, AgentConfig } from '../../config/agent-config';
import { messageKind, messageMeta } from '../../debug/helpers/message-kind';
import { stripDebugOps } from '../../debug/helpers/strip-debug-branch';
import { DebugRecorderService } from '../../debug/services/debug-recorder.service';

/** Типи, останній рядок яких новий клієнт отримує одразу після підключення: індекс роутів. Стейт — `state.full` йому окремо. */
const REPLAYED: ReadonlySet<AgentToMacMessage['type']> = new Set(['shell']);

/**
 * Канал для Mac-аппки як клієнта (режим standalone): локальний Unix-сокет з тими самими JSON-рядками,
 * що раніше йшли через stdin / stdout. Аппка тут така сама, як Web UI: отримує знімки й шле натискання.
 * Сокет доступний лише власнику (права 600), тож токен не потрібен. Клієнтів може бути кілька.
 */
@Injectable()
export class MacAppChannelService implements OnApplicationShutdown {
  private readonly _logger = new Logger(MacAppChannelService.name);
  /** Рядки від клієнтів. */
  readonly lines$ = new Subject<string>();
  /** Останній клієнт відключився. */
  readonly empty$ = new Subject<void>();
  /** Новий клієнт: функція пише рядок лише йому (повний стейт, який не можна повторити останнім рядком). */
  readonly connected$ = new Subject<(message: AgentToMacMessage) => void>();
  private readonly _clients = new Set<Socket>();
  private readonly _last = new Map<string, string>();
  private _server: Server | null = null;

  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _debug: DebugRecorderService,
  ) {}

  start() {
    const path = this._config.appSocketPath;
    mkdirSync(dirname(path), { recursive: true });
    // Сокет лишився від сервера, що впав: якщо на ньому ніхто не слухає, прибираємо його.
    const probe = connect(path);
    probe.once('connect', () => {
      probe.destroy();
      this._logger.error(`another server already listens on ${path}`);
    });
    probe.once('error', () => {
      rmSync(path, { force: true });
      this._listen(path);
    });
  }

  send(message: AgentToMacMessage) {
    const line = `${JSON.stringify(message)}\n`;
    if (REPLAYED.has(message.type)) this._last.set(message.type, line);
    if (this._clients.size > 0) this._recordOut(message);
    for (const client of this._clients) if (client.writable) client.write(line);
  }

  onApplicationShutdown() {
    for (const client of this._clients) client.destroy();
    this._server?.close();
    if (this._server) {
      rmSync(this._config.appSocketPath, { force: true });
      rmSync(this._config.serverInfoPath, { force: true });
    }
  }

  private _listen(path: string) {
    const server = createServer((client) => this._accept(client));
    server.on('error', (error) => this._logger.error(`app channel failed: ${error.message}`));
    server.listen(path, () => {
      chmodSync(path, 0o600);
      this._writeInfo();
      this._logger.log(`app channel listens on ${path}`);
    });
    this._server = server;
  }

  private _accept(client: Socket) {
    this._clients.add(client);
    for (const line of this._last.values()) client.write(line);
    this.connected$.next((message) => {
      this._recordOut(message);
      client.write(`${JSON.stringify(message)}\n`);
    });
    // A client that went away mid-write fails with EPIPE: readline re-emits the socket's error on itself, and an
    // unhandled 'error' there kills the whole server. Both get a listener; the socket is just dropped.
    createInterface({ input: client })
      .on('line', (line) => {
        this._recordIn(line);
        this.lines$.next(line);
      })
      .on('error', () => client.destroy());
    client.on('error', () => client.destroy());
    client.on('close', () => {
      this._clients.delete(client);
      if (this._clients.size === 0) this.empty$.next();
    });
  }

  /** Debug: рядок аппці (без операцій гілки самого Debug, інакше кожен запис народжував би новий). */
  private _recordOut(message: AgentToMacMessage) {
    if (!this._debug.isOn('mac')) return;
    let payload: unknown = message;
    if (message.type === 'state.patch') {
      const patch = stripDebugOps(message.data);
      if (!patch) return;
      payload = { ...message, data: patch };
    }
    const meta = messageMeta(message);
    const omitPayload = meta.type === 'devices';
    this._debug.record({ client: 'mac', channel: 'socket', direction: 'out', kind: messageKind(meta.type), name: meta.type, correlationId: omitPayload ? null : meta.correlationId, payload, omitPayload });
  }

  private _recordIn(line: string) {
    if (!this._debug.isOn('mac')) return;
    let message: unknown = line;
    try {
      message = JSON.parse(line);
    } catch {
      // Кривий рядок пишемо як є.
    }
    const meta = messageMeta(message);
    const omitPayload = meta.type === 'devices';
    this._debug.record({ client: 'mac', channel: 'socket', direction: 'in', kind: messageKind(meta.type), name: meta.type, correlationId: omitPayload ? null : meta.correlationId, payload: message, omitPayload });
  }

  /** Паспорт запущеного сервера: за ним аппка бачить, що працює стара збірка, і перезапускає її. */
  private _writeInfo() {
    const script = process.argv[1] ?? '';
    const worker = this._config.workerPath ?? '';
    const modifiedAt = (path: string) => (path && existsSync(path) ? statSync(path).mtimeMs / 1000 : null);
    // Воркер — частина сервера: нова його збірка теж означає перезапуск.
    const info = { pid: process.pid, script, scriptModifiedAt: modifiedAt(script), worker, workerModifiedAt: modifiedAt(worker) };
    writeFileSync(this._config.serverInfoPath, JSON.stringify(info));
  }
}
