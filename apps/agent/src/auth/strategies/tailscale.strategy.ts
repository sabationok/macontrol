import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { RELAY_DEVICE_COOKIE, WEB_SESSION_COOKIE, type AppNextStep } from '@macontrol/contracts';
import { API_ERROR_CODES, AppException } from '../../common/app-exception';
import { readCookie } from '../../common/read-cookie';
import { AGENT_CONFIG, AgentConfig } from '../../config/agent-config';
import { PairingService } from '../../devices/services/pairing.service';
import { WebEntryService } from '../../devices/services/web-entry.service';
import { TailscaleService } from '../../tailscale';
import { WebSessionsService } from '../../web-auth';
import { requestPath } from '../helpers/request-path';
import type { Principal } from '../types/principal.types';
import { AgentToken } from './agent-token';
import { readBearer, type AuthStrategy } from './auth-strategy.types';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * `https://<mac>.ts.net` через `tailscale serve` на окремий loopback-порт. Канал: serve увімкнений і запит від
 * власника tailnet (`Tailscale-User-Login` ставить serve, копії клієнта він вирізає). Далі кукі same-origin:
 * `mc_device` (пристрій tailnet) і `mc_session` (жива сесія). Немає їх — стратегія сама заводить пристрій і сесію
 * на цій же відповіді (owner, 2026-12-22 / 2026-12-23): власника вже довів Tailscale, кроку входу немає. Bearer токен пристрою тут не діє:
 * довіра пристрою сама Web UI не відкриває. Головний токен агента лишається для розробки.
 */
@Injectable()
export class TailscaleStrategy implements AuthStrategy {
  readonly id = 'tailscale' as const;
  private readonly _tailnetPort: number;

  constructor(
    @Inject(AGENT_CONFIG) config: AgentConfig,
    private readonly _agentToken: AgentToken,
    private readonly _tailscale: TailscaleService,
    private readonly _pairing: PairingService,
    private readonly _sessions: WebSessionsService,
    private readonly _entry: WebEntryService,
  ) {
    this._tailnetPort = config.tailnetPort;
  }

  matches(req: Request): boolean {
    return requestPath(req, this._tailnetPort).type === 'tailnet';
  }

  /** Браузер власника tailnet завжди входить сесією. */
  signsIn(): boolean {
    return true;
  }

  authenticate(req: Request, res: Response): Principal | null {
    const path = requestPath(req, this._tailnetPort);
    const login = path.type === 'tailnet' ? path.login : null;
    if (!(this._tailscale.isServing && this._tailscale.isOwner(login))) {
      throw new AppException(API_ERROR_CODES.untrustedNetwork, 'Not the owner of this tailnet', HttpStatus.FORBIDDEN);
    }
    this._checkOrigin(req);

    const bearer = readBearer(req);
    if (bearer && this._agentToken.matches(bearer)) return { kind: 'agent' };

    const deviceToken = readCookie(req.headers.cookie, RELAY_DEVICE_COOKIE);
    const deviceId = deviceToken ? this._pairing.findDeviceId(deviceToken, 'tailnet') : null;
    const sessionToken = deviceId === null ? null : readCookie(req.headers.cookie, WEB_SESSION_COOKIE);
    const session = deviceId !== null && sessionToken ? this._sessions.validate(sessionToken, deviceId) : null;
    if (session && deviceId !== null) return { kind: 'web', deviceId, sessionId: session.id };
    // Кроку входу через Tailscale немає (owner, 2026-12-23): сесію відкриває сам guard на цьому ж запиті.
    return this._entry.tailnetEnter(req, res, deviceId === null ? null : { kind: 'web-device', deviceId });
  }

  /** Сюди доходить лише браузер, якому «Нові пристрої: Заборонено» не дали пристрою: звичне сполучення. */
  entryStep(): AppNextStep {
    return { type: 'pair', action: 'scan' };
  }

  /** Кукі браузер шле й на запити з чужих сайтів: не-GET приймаємо лише з нашого origin (SameSite=Lax — другий шар). */
  private _checkOrigin(req: Request) {
    const origin = req.headers.origin;
    if (SAFE_METHODS.has(req.method) || !origin) return;
    const { url } = this._tailscale.state;
    if (url && origin === url) return;
    throw new AppException(API_ERROR_CODES.forbiddenOrigin, 'Cross-site request', HttpStatus.FORBIDDEN);
  }
}
