import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Subject } from 'rxjs';
import type { DebugClientKind, DebugRecordingLive } from '@macontrol/contracts';
import { DEBUG_DEFAULT_TTL_MINUTES, DEBUG_MAX_TTL_MINUTES } from '../constants/debug';
import { StartDebugSessionDto } from '../dto/start-debug-session.dto';
import type { DebugSessionEntity } from '../entities/debug-session.entity';
import { DebugSessionsRepository } from '../repositories/debug-sessions.repository';

const CLIENT_KINDS: readonly DebugClientKind[] = ['web', 'mac', 'bot', 'worker'];
const ALL_SCOPES = ['http', 'realtime', 'state', 'actions', 'errors'];

/**
 * Вмикач Debug: сесії в БД, діючі — у памʼяті, щоб рекордер каналу питав «чи писати» без запиту до БД. Сесія живе
 * до `endsAt` (рестарт сервера її не губить) або до `stop`. Вирішує лише сервер; клієнт бачить `debug.live.recording`.
 */
@Injectable()
export class DebugSessionsService implements OnModuleInit, OnModuleDestroy {
  /** Сесії змінились (старт, стоп, сплив TTL): стейт і сторінки Debug перераховуються. */
  readonly changed$ = new Subject<void>();
  private _active: DebugSessionEntity[] = [];
  private _expiry?: NodeJS.Timeout;

  constructor(private readonly _repo: DebugSessionsRepository) {}

  onModuleInit() {
    this._reload();
  }

  onModuleDestroy() {
    clearTimeout(this._expiry);
  }

  /** Діючі сесії. */
  get active(): readonly DebugSessionEntity[] {
    return this._active;
  }

  /** Діюча сесія, що покриває клієнта (своя або `all`; воркер — лише своя, бо стан він шле часто); null — не писати. */
  sessionFor(client: DebugClientKind, clientId?: string | null): DebugSessionEntity | null {
    if (this._active.length === 0) return null;
    const now = new Date().toISOString();
    return (
      this._active.find(
        (session) => session.endsAt > now && (session.clientKind === client || (session.clientKind === 'all' && client !== 'worker')) && (!session.clientId || session.clientId === clientId),
      ) ?? null
    );
  }

  /** `debug.live.recording`: який клієнт зараз записується. */
  recording(): DebugRecordingLive {
    return Object.fromEntries(CLIENT_KINDS.map((kind) => [kind, !!this.sessionFor(kind)])) as DebugRecordingLive;
  }

  /** Нова сесія; попередня того самого клієнта зупиняється. */
  start(dto: StartDebugSessionDto): DebugSessionEntity {
    const minutes = Math.min(Math.max(1, Math.round(dto.minutes ?? DEBUG_DEFAULT_TTL_MINUTES)), DEBUG_MAX_TTL_MINUTES);
    const now = new Date();
    for (const session of this._active.filter((item) => item.clientKind === dto.clientKind && (item.clientId ?? null) === (dto.clientId ?? null))) {
      this._repo.update({ id: session.id }, { stoppedAt: now.toISOString() });
    }
    const session = this._repo.create({
      clientKind: dto.clientKind,
      clientId: dto.clientId ?? null,
      userId: dto.userId ?? null,
      scopes: dto.scopes?.length ? dto.scopes : ALL_SCOPES,
      startedAt: now.toISOString(),
      endsAt: new Date(now.getTime() + minutes * 60_000).toISOString(),
      stoppedAt: null,
    });
    this._reload();
    return session;
  }

  /** Зупинити одну сесію або (без id) усі діючі. */
  stop(id?: number) {
    const stoppedAt = new Date().toISOString();
    for (const session of this._active.filter((item) => id === undefined || item.id === id)) this._repo.update({ id: session.id }, { stoppedAt });
    this._reload();
  }

  private _reload() {
    this._active = this._repo.findMany({ activeAt: new Date().toISOString() }, { order: { startedAt: 'DESC' } });
    clearTimeout(this._expiry);
    const next = this._active.map((session) => Date.parse(session.endsAt)).sort((a, b) => a - b)[0];
    // Сплив TTL — сесія сама вимикається; таймер не тримає процес.
    if (next !== undefined) this._expiry = setTimeout(() => this._reload(), Math.max(1000, next - Date.now() + 50)).unref();
    this.changed$.next();
  }
}
