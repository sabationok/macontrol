import { Body, Controller, Get, Headers, HttpStatus, Inject, Param, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { DevicePairingPoll } from '@macontrol/contracts';
import { AppResponse } from '../common/app-response';
import { API_ERROR_CODES, AppException } from '../common/app-exception';
import { Protect } from '../auth/decorators/protect.decorator';
import { PublicRoute } from '../auth/decorators/public-route.decorator';
import { requestPath } from '../auth/helpers/request-path';
import { AGENT_CONFIG, type AgentConfig } from '../config/agent-config';
import { DEFAULT_IDLE_MINUTES } from '../web-auth/constants/web-auth';
import { setDeviceCookie, setSessionCookie } from '../web-auth/helpers/web-auth-cookies';
import { WebSessionsService } from '../web-auth/services/web-sessions.service';
import { isDevicePublicKey } from '@macontrol/channel';
import { PairDeviceDto } from './dto/pair-device.dto';
import { PairingService } from './services/pairing.service';

/**
 * Без токена. Tailscale пускає лише власника tailnet. LAN: у пристрою ще немає ключа на сервері, тож `pair` і `pair/:requestId`
 * без підпису (`@Protect('plain')`); код живе хвилини, `requestId` знає лише пристрій.
 */
@Controller('api/devices')
export class DevicesController {
  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _pairing: PairingService,
    private readonly _sessions: WebSessionsService,
  ) {}

  /**
   * Код з QR міняється на запит, який чекає «Дозволити» на Mac. Локально пристрій шле ще й свій публічний ключ:
   * без нього сервер не перевірить його підписи, тож без ключа локальне сполучення не приймається.
   */
  @PublicRoute()
  @Protect('plain')
  @Post('pair')
  pair(@Req() req: Request, @Body() body: PairDeviceDto, @Headers('user-agent') userAgent?: string): AppResponse<{ requestId: string }> {
    // Код приймається лише тим шляхом, яким прийшов запит: локальний QR не діє через tailnet.
    const via = requestPath(req, this._config.tailnetPort).type === 'tailnet' ? 'tailnet' : 'local';
    const publicKey = via === 'local' ? (isDevicePublicKey(body?.key) ? body.key : null) : null;
    if (via === 'local' && !publicKey) throw new AppException(API_ERROR_CODES.invalidCommand, 'Device key required', HttpStatus.BAD_REQUEST);
    const code = typeof body?.code === 'string' ? body.code : null;
    const requestId = code ? this._pairing.request({ code, userAgent: userAgent ?? null, via, publicKey }) : null;
    if (!requestId) throw new AppException(API_ERROR_CODES.unauthorized, 'Pairing code expired or invalid', HttpStatus.UNAUTHORIZED);
    return AppResponse.ok({ requestId });
  }

  /**
   * Пристрій питає, чи його вже дозволили. id запиту випадковий і відомий лише йому. Перша сесія `mc_session`
   * приходить одразу, тож після «Дозволити» Web UI відкривається без пароля. Tailscale: ще й HttpOnly `mc_device`.
   * LAN: замість токена — id пристрою, яким браузер підписує запити; кука сесії без Secure (простий http).
   */
  @PublicRoute()
  @Protect('plain')
  @Get('pair/:requestId')
  poll(@Param('requestId') requestId: string, @Res({ passthrough: true }) res: Response): AppResponse<DevicePairingPoll> {
    const result = this._pairing.poll(requestId);
    if (result.status !== 'approved') return AppResponse.ok({ status: result.status });
    setSessionCookie(res, this._sessions.create(result.deviceId, DEFAULT_IDLE_MINUTES).token, result.via !== 'tailnet');
    if (result.via !== 'tailnet') return AppResponse.ok({ status: 'approved', deviceId: result.deviceId });
    setDeviceCookie(res, result.token);
    return AppResponse.ok({ status: 'approved' });
  }
}
