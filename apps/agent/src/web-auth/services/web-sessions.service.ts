import { Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { EntryPoint, WebSessionIdleMinutes, WebSessionInfo } from '@macontrol/contracts';
import { SESSION_RETENTION_MS } from '../constants/web-auth';
import type { CreateWebSessionDto } from '../dto/create-web-session.dto';
import type { FindOneWebSessionQuery } from '../query/find-one-web-session.query';
import { WebSessionsRepository } from '../repositories/web-sessions.repository';
import { DevicesRepository } from '../../devices/repositories/devices.repository';
import type { EntryContext } from '../types/entry-login.types';
import type { ActiveWebSession, CreatedWebSession, ListedWebSession } from '../types/web-session.types';

export type { ActiveWebSession, CreatedWebSession } from '../types/web-session.types';

/** `idleMinutes` 0 — без ліміту бездіяльності: сесія живе до виходу чи відкликання. */
const expiryOf = (from: number, idleMinutes: number): string | null => (idleMinutes > 0 ? new Date(from + idleMinutes * 60_000).toISOString() : null);

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

/**
 * Ковзні вебсесії: opaque-токен у куці `mc_session`, у SQLite лише його sha256. Сесія належить пристрою
 * (`mc_device`) і гасне, коли між запитами минуло більше за вибраний таймаут, при виході або відкликанні пристрою.
 */
@Injectable()
export class WebSessionsService {
  /** З'явилась або зникла сесія: перебудувати сторінку «Вхід». */
  readonly changed$ = new Subject<void>();

  constructor(
    private readonly _sessions: WebSessionsRepository,
    // Перевизначення «Сесії» живе в таблиці пристроїв (`devices.idleMinutes` / `rememberMinutes`): читаємо лише його.
    private readonly _devices: DevicesRepository,
  ) {}

  /** Нова сесія пристрою. Повертає токен для куки (лише тут він існує у відкритому вигляді). */
  create(deviceId: number, entryIdleMinutes: WebSessionIdleMinutes, context: EntryContext = { entry: 'local' }): CreatedWebSession {
    const now = Date.now();
    // Перевизначення пристрою перемагає налаштування входу; без нього — значення точки.
    const idleMinutes = this._deviceIdle(deviceId) ?? entryIdleMinutes;
    this._sessions.delete({ staleBefore: new Date(now - SESSION_RETENTION_MS).toISOString() });
    const token = randomBytes(32).toString('base64url');
    const id = randomUUID();
    const at = new Date(now).toISOString();
    const dto: CreateWebSessionDto = { id, tokenHash: sha256(token), deviceId, idleMinutes, entry: context.entry, connection: context.entry === 'web' ? (context.connection ?? null) : null, createdAt: at, lastActiveAt: at };
    this._sessions.create(dto);
    this.changed$.next();
    return { token, session: { id, deviceId, idleMinutes: dto.idleMinutes, expiresAt: expiryOf(now, dto.idleMinutes) } };
  }

  /** Продовжує живу сесію пристрою. null — немає, чужа, відкликана або протухла. */
  validate(token: string, deviceId: number): ActiveWebSession | null {
    return this._renew({ tokenHash: sha256(token), deviceId, revoked: false });
  }

  /** Те саме, але пристрій береться з самої сесії (LAN: кука без кадру каналу). */
  validateByToken(token: string): ActiveWebSession | null {
    return this._renew({ tokenHash: sha256(token), revoked: false });
  }

  revoke(id: string) {
    this._revoke(id, new Date().toISOString());
  }

  /** Таймаут і строк живої сесії за id (без продовження). */
  info(id: string): WebSessionInfo | null {
    const row = this._sessions.findOne({ id, revoked: false });
    if (!row) return null;
    const idleMinutes = this._idleOf(row);
    return { idleMinutes: idleMinutes as WebSessionIdleMinutes, expiresAt: expiryOf(Date.parse(row.lastActiveAt), idleMinutes) };
  }

  /** Живі сесії всіх пристроїв, найсвіжіші перші (без продовження). Протухлі за таймаутом сюди не потрапляють. */
  active(): ListedWebSession[] {
    const now = Date.now();
    return this._sessions
      .findMany({ revoked: false }, { order: { lastActiveAt: 'DESC' } })
      .map((row) => ({ row, idleMinutes: this._idleOf(row) }))
      .filter(({ row, idleMinutes }) => idleMinutes === 0 || now - Date.parse(row.lastActiveAt) <= idleMinutes * 60_000)
      .map(({ row, idleMinutes }) => ({
        id: row.id,
        deviceId: row.deviceId,
        lastActiveAt: row.lastActiveAt,
        expiresAt: expiryOf(Date.parse(row.lastActiveAt), idleMinutes),
        entry: row.entry as EntryPoint,
        connection: row.connection,
      }));
  }

  /** Завершує всі живі сесії точки входу (для `web` — лише одного з'єднання, якщо задано). Повертає скільки завершено. */
  endAllOfEntry(context: EntryContext): number {
    const at = new Date().toISOString();
    const rows = this._sessions.findMany({ revoked: false, entry: context.entry }).filter((row) => context.entry !== 'web' || !context.connection || row.connection === context.connection);
    for (const row of rows) this._sessions.update({ id: row.id, revoked: false }, { revokedAt: at });
    if (rows.length) this.changed$.next();
    return rows.length;
  }

  /** «Пам'ятати вхід» пристрою для куки при вході: перевизначення, інакше значення точки (`fallback`). */
  rememberMinutesOf(deviceId: number, fallback: number): number {
    return this._devices.findOne({ id: deviceId }, { select: ['id', 'rememberMinutes'] })?.rememberMinutes ?? fallback;
  }

  /** Перевизначення «Вихід після бездіяльності» пристрою; null — немає, береться значення сесії. */
  private _deviceIdle(deviceId: number): number | null {
    return this._devices.findOne({ id: deviceId }, { select: ['id', 'idleMinutes'] })?.idleMinutes ?? null;
  }

  /** Чинний таймаут сесії: перевизначення пристрою, інакше те, що записано при вході. */
  private _idleOf(row: { deviceId: number; idleMinutes: number }): number {
    return this._deviceIdle(row.deviceId) ?? row.idleMinutes;
  }

  private _renew(query: FindOneWebSessionQuery): ActiveWebSession | null {
    const row = this._sessions.findOne(query);
    if (!row) return null;
    const now = Date.now();
    const idleMinutes = this._idleOf(row);
    if (idleMinutes > 0 && now - Date.parse(row.lastActiveAt) > idleMinutes * 60_000) {
      this._revoke(row.id, new Date(now).toISOString());
      return null;
    }
    this._sessions.update({ id: row.id }, { lastActiveAt: new Date(now).toISOString() });
    return { id: row.id, deviceId: row.deviceId, idleMinutes: idleMinutes as WebSessionIdleMinutes, expiresAt: expiryOf(now, idleMinutes) };
  }

  private _revoke(id: string, at: string) {
    if (this._sessions.update({ id, revoked: false }, { revokedAt: at })) this.changed$.next();
  }

  static info(session: ActiveWebSession): WebSessionInfo {
    return { idleMinutes: session.idleMinutes, expiresAt: session.expiresAt };
  }
}
