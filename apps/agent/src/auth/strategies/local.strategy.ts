import { Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { WEB_SESSION_COOKIE } from '@macontrol/contracts';
import type { ChannelRequest } from '../../channel/helpers/channel-middleware';
import { readCookie } from '../../common/read-cookie';
import { AGENT_CONFIG, AgentConfig } from '../../config/agent-config';
import { PairingService } from '../../devices/services/pairing.service';
import { WebSessionsService } from '../../web-auth/services/web-sessions.service';
import { requestPath } from '../helpers/request-path';
import type { Principal } from '../types/principal.types';
import { AgentToken } from './agent-token';
import { readBearer, type AuthStrategy } from './auth-strategy.types';

/**
 * Цей Mac і LAN на основних портах, у будь-якій мережі (власник, 2026-12-09: довіреної мережі для входу немає).
 * Відкритим запитом — лише головний токен агента (Mac-аппка, розробка; на LAN відкритий `/api/*` закриває
 * `channelMiddleware`). Браузер — лише шифрованим каналом: канал, підписаний ключем сполученого пристрою, плюс
 * сесія `mc_session` (у кадрі вона `x-mc-session`) — `web`; без сесії — `web-device`, лише на вхід підписом.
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

  /** Вхід через сесію лише в каналі: відкритий http не несе ні пароля, ні сесії. */
  signsIn(req: Request): boolean {
    return Boolean((req as ChannelRequest).channel);
  }

  authenticate(req: Request): Principal | null {
    const channel = (req as ChannelRequest).channel;
    if (!channel) {
      const token = readBearer(req);
      return token && this._agentToken.matches(token) ? { kind: 'agent' } : null;
    }
    const { deviceId } = channel;
    if (deviceId === null || !this._pairing.deviceExists(deviceId)) return null;
    const sessionToken = readCookie(req.headers.cookie, WEB_SESSION_COOKIE);
    const session = sessionToken ? this._sessions.validate(sessionToken, deviceId) : null;
    return session ? { kind: 'web', deviceId, sessionId: session.id } : { kind: 'web-device', deviceId };
  }
}
