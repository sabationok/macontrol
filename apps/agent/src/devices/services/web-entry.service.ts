import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { API_ERROR_CODES, AppException } from '../../common/app-exception';
import { requestPath } from '../../auth/helpers/request-path';
import type { Principal } from '../../auth/types/principal.types';
import { AGENT_CONFIG, type AgentConfig } from '../../config/agent-config';
import { entryOfRequest, EntryLoginSettingsService, setDeviceCookie, setSessionCookie, WebSessionsService } from '../../web-auth';
import { PairingService } from './pairing.service';

/**
 * Як браузер отримує пристрій і сесію: після сполучення, входу паролем чи сам, через tailnet. Кукі ставляться тут,
 * на ту саму відповідь, тож запит іде далі вже з сесією.
 */
@Injectable()
export class WebEntryService {
  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _pairing: PairingService,
    private readonly _sessions: WebSessionsService,
    private readonly _entryLogin: EntryLoginSettingsService,
  ) {}

  /**
   * Власник tailnet входить сам (owner, 2026-12-23): Tailscale вже довів, хто це, тож сесію відкриває guard на
   * першому ж запиті без сесії. Браузер без пристрою отримує новий, якщо «Нові пристрої» не заборонені; інакше null,
   * і клієнт отримує звичний `next`.
   */
  tailnetEnter(req: Request, res: Response, principal: Principal | null): Principal | null {
    // Чужий сайт у браузері власника не відкриває йому сесію і не заводить пристрій (CSRF): лише свій origin,
    // пряма навігація або не-браузерний клієнт (без заголовка).
    if (!isOwnFetch(req)) return principal;
    if (principal?.kind === 'web-device') return this._open(req, res, principal.deviceId);
    if (principal || !this.newDevicesAllowed(req)) return principal;
    const { deviceId, token } = this._pairing.tailnetOwnerDevice(req.headers['user-agent'] ?? null);
    setDeviceCookie(res, token);
    return this._open(req, res, deviceId);
  }

  startSession(req: Request, res: Response, deviceId: number): string {
    const context = entryOfRequest(req, this._config.tailnetPort);
    const login = this._entryLogin.effective(context);
    const { token, session } = this._sessions.create(deviceId, login.idleMinutes, context);
    setSessionCookie(res, token, {
      rememberMinutes: this._sessions.rememberMinutesOf(deviceId, login.rememberMinutes),
      plain: requestPath(req, this._config.tailnetPort).type !== 'tailnet',
    });
    return session.id;
  }

  newDevicesAllowed(req: Request): boolean {
    const context = entryOfRequest(req, this._config.tailnetPort);
    return context.entry === 'local' || this._entryLogin.effective(context).newDevices !== 'off';
  }

  requireNewDevices(req: Request) {
    if (!this.newDevicesAllowed(req)) {
      throw new AppException(API_ERROR_CODES.unauthorized, 'New devices are not allowed on this entry point', HttpStatus.FORBIDDEN);
    }
  }

  private _open(req: Request, res: Response, deviceId: number): Principal {
    return { kind: 'web', deviceId, sessionId: this.startSession(req, res, deviceId) };
  }
}

const OWN_FETCH_SITES = new Set(['same-origin', 'none']);

function isOwnFetch(req: Request): boolean {
  const site = req.headers['sec-fetch-site'];
  return typeof site !== 'string' || OWN_FETCH_SITES.has(site);
}
