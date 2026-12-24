import { Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { SIGN_HEADERS } from '@macontrol/channel';
import { WEB_SESSION_COOKIE, type AppNextStep } from '@macontrol/contracts';
import { readCookie } from '../../common/read-cookie';
import { AGENT_CONFIG, AgentConfig } from '../../config/agent-config';
import { PairingService } from '../../devices/services/pairing.service';
import { WebSessionsService } from '../../web-auth/services/web-sessions.service';
import { isDirectLoopback, requestPath } from '../helpers/request-path';
import type { Principal } from '../types/principal.types';
import { AgentToken } from './agent-token';
import { readBearer, type AuthStrategy } from './auth-strategy.types';

/**
 * Цей Mac і LAN на основних портах, у будь-якій мережі (власник, 2026-12-09: довіреної мережі для входу немає).
 * На цьому Mac — лише Bearer агента. На LAN сесія — кука `mc_session` (`web`); без неї пристрій, названий заголовком
 * `x-mc-device`, — `web-device`, лише на вхід підписом. Що запит справді від пристрою, перевіряє `ProtectionGuard`.
 * Тунель (ngrok тощо) сюди не підключати: він прийшов би як loopback з правами Mac-аппки.
 */
@Injectable()
export class LocalStrategy implements AuthStrategy {
  readonly id = 'local' as const;
  private readonly _tailnetPort: number;

  constructor(
    @Inject(AGENT_CONFIG) config: AgentConfig,
    private readonly _agentToken: AgentToken,
    private readonly _pairing: PairingService,
    private readonly _sessions: WebSessionsService,
  ) {
    this._tailnetPort = config.tailnetPort;
  }

  matches(req: Request): boolean {
    return requestPath(req, this._tailnetPort).type !== 'tailnet';
  }

  /** LAN і браузер на самому Mac входять сесією. Аппка (Bearer) теж іде loopback-ом, але з токеном вона вже principal. */
  signsIn(req: Request): boolean {
    return this._isLan(req) || isDirectLoopback(req, this._tailnetPort);
  }

  authenticate(req: Request): Principal | null {
    if (this._isLan(req)) return this._authenticateLan(req);
    const token = readBearer(req);
    if (token && this._agentToken.matches(token)) return { kind: 'agent' };
    // Браузер на цьому Mac увійшов паролем (`local-login`): сесія в куці, але лише для прямого loopback, не для тунелю.
    return isDirectLoopback(req, this._tailnetPort) ? this._sessionPrincipal(req) : null;
  }

  /** Браузер на цьому Mac входить паролем Web UI без сполучення; у LAN несполучений пристрій іде на сполучення. */
  entryStep(req: Request, principal: Principal | null): AppNextStep {
    if (principal || !this._isLan(req)) return { type: 'auth', action: 'login' };
    return { type: 'pair', action: 'scan' };
  }

  private _isLan(req: Request): boolean {
    return requestPath(req, this._tailnetPort).type === 'lan';
  }

  private _sessionPrincipal(req: Request): Principal | null {
    const sessionToken = readCookie(req.headers.cookie, WEB_SESSION_COOKIE);
    const session = sessionToken ? this._sessions.validateByToken(sessionToken) : null;
    return session && this._pairing.deviceExists(session.deviceId) ? { kind: 'web', deviceId: session.deviceId, sessionId: session.id } : null;
  }

  private _authenticateLan(req: Request): Principal | null {
    const sessionToken = readCookie(req.headers.cookie, WEB_SESSION_COOKIE);
    const session = sessionToken ? this._sessions.validateByToken(sessionToken) : null;
    if (session) return this._sessionPrincipal(req);
    const id = req.headers[SIGN_HEADERS.device];
    const deviceId = typeof id === 'string' ? Number(id) : NaN;
    return Number.isSafeInteger(deviceId) && String(deviceId) === id && this._pairing.deviceExists(deviceId) ? { kind: 'web-device', deviceId } : null;
  }
}
