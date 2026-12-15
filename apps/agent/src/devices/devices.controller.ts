import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Inject, Param, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { AccessPathInfo, DeviceLocalLogin, DevicePairingCodeStart, DevicePairingPoll } from '@macontrol/contracts';
import { AppResponse } from '../common/app-response';
import { API_ERROR_CODES, AppException } from '../common/app-exception';
import type { AuthedRequest } from '../auth/types/principal.types';
import { PairByProviderDto } from './dto/pair-by-provider.dto';
import { PublicRoute } from '../auth/decorators/public-route.decorator';
import { isDirectLoopback, requestPath } from '../auth/helpers/request-path';
import { AGENT_CONFIG, type AgentConfig } from '../config/agent-config';
import { DashboardPasswordService, entryOfRequest, EntryLoginSettingsService, setDeviceCookie, setSessionCookie, WebSessionsService } from '../web-auth';
import { LocalLoginDto } from './dto/local-login.dto';
import { PairingService } from './services/pairing.service';

/** Без токена: сполучення і вхід з цього Mac. Tailnet гард пускає лише від власника tailnet. */
@Controller('api/devices')
export class DevicesController {
  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _pairing: PairingService,
    private readonly _sessions: WebSessionsService,
    private readonly _password: DashboardPasswordService,
    private readonly _entryLogin: EntryLoginSettingsService,
  ) {}

  /** Яким шляхом прийшов цей запит. Web UI вибирає за цим вхід: цей Mac паролем, інший пристрій у LAN сполученням. */
  @PublicRoute()
  @Get('path')
  path(@Req() req: Request): AppResponse<AccessPathInfo> {
    const path = requestPath(req, this._config.tailnetPort).type;
    // Loopback без перевірки Host / Origin / проксі-заголовків (тунель до агента) вважається чужим: потрібне сполучення.
    return AppResponse.ok({
      path: path === 'loopback' && !isDirectLoopback(req, this._config.tailnetPort) ? 'lan' : path,
      confirm: this._pairing.confirmations(),
    });
  }

  /**
   * Вхід паролем Web UI з браузера на цьому Mac, без сполучення: пароль той самий, що й для Tailscale. Дає токен
   * пристрою (Bearer), тож далі працює той самий шлях, що й після QR. З інших адрес і через тунелі — 403.
   */
  @PublicRoute()
  @Post('local-login')
  @HttpCode(HttpStatus.OK)
  localLogin(@Req() req: Request, @Body() body: Partial<LocalLoginDto>, @Headers('user-agent') userAgent?: string): AppResponse<DeviceLocalLogin> {
    if (!isDirectLoopback(req, this._config.tailnetPort)) {
      throw new AppException(API_ERROR_CODES.unauthorized, 'Password login without pairing works only from this Mac', HttpStatus.FORBIDDEN);
    }
    if (typeof body?.password !== 'string' || !body.password) throw new AppException(API_ERROR_CODES.invalidCommand, 'password is required');
    const deviceId = this._pairing.localBrowserDevice(userAgent ?? null);
    this._password.verify(deviceId, body.password);
    return AppResponse.ok({ token: this._pairing.issueToken(deviceId) });
  }

  /**
   * «Сполучити кодом» для пристрою без камери: сторінка показує короткий код і чекає, Mac показує його в «Це ви?».
   * Лише LAN і цей Mac: tailnet сполучається своїм QR. Далі те саме опитування `pair/:requestId`.
   */
  @PublicRoute()
  @Post('pair/code')
  @HttpCode(HttpStatus.OK)
  pairByCode(@Req() req: Request, @Headers('user-agent') userAgent?: string): AppResponse<DevicePairingCodeStart> {
    if (requestPath(req, this._config.tailnetPort).type === 'tailnet') {
      throw new AppException(API_ERROR_CODES.unauthorized, 'Pair through the tailnet QR', HttpStatus.FORBIDDEN);
    }
    this._requireNewDevices(req);
    return AppResponse.ok(this._pairing.requestByCode(userAgent ?? null, req.socket.remoteAddress ?? ''));
  }

  /** Почати сполучення через адаптер підтвердження, тільки після перевірки Tailscale guard. */
  @PublicRoute()
  @Post('pair/provider')
  @HttpCode(HttpStatus.OK)
  pairByProvider(@Req() req: AuthedRequest, @Body() body: PairByProviderDto, @Headers('user-agent') userAgent?: string): AppResponse<DevicePairingCodeStart> {
    if (req.auth?.strategy !== 'tailscale') {
      throw new AppException(API_ERROR_CODES.unauthorized, 'Provider pairing requires Tailscale', HttpStatus.FORBIDDEN);
    }
    this._requireNewDevices(req);
    if (typeof body?.adapter !== 'string' || !body.adapter || body.adapter === 'mac') {
      throw new AppException(API_ERROR_CODES.invalidCommand, 'A confirmation provider is required');
    }
    return AppResponse.ok(this._pairing.requestByProvider(userAgent ?? null, body.adapter));
  }

  /** Код з QR міняється на запит, який чекає «Дозволити» на Mac. */
  @PublicRoute()
  @Post('pair')
  pair(@Req() req: Request, @Body() body: { code?: string }, @Headers('user-agent') userAgent?: string): AppResponse<{ requestId: string }> {
    // Код приймається лише тим шляхом, яким прийшов запит: локальний QR не діє через tailnet.
    this._requireNewDevices(req);
    const via = requestPath(req, this._config.tailnetPort).type === 'tailnet' ? 'tailnet' : 'local';
    const requestId = body?.code ? this._pairing.request(body.code, userAgent ?? null, via) : null;
    if (!requestId) throw new AppException(API_ERROR_CODES.pairingExpired, 'Pairing code expired or invalid', HttpStatus.UNAUTHORIZED);
    return AppResponse.ok({ requestId });
  }

  /**
   * Пристрій питає, чи його вже дозволили. id запиту випадковий і відомий лише йому.
   * LAN: токен пристрою в тілі (Bearer). Tailscale: токен не в тілі, а в HttpOnly `mc_device` плюс перша
   * сесія `mc_session`, тож одразу після «Дозволити» Web UI відкривається без пароля.
   */
  @PublicRoute()
  @Get('pair/:requestId')
  poll(@Param('requestId') requestId: string, @Res({ passthrough: true }) res: Response): AppResponse<DevicePairingPoll> {
    const result = this._pairing.poll(requestId);
    if (result.status !== 'approved') return AppResponse.ok({ status: result.status });
    if (result.via !== 'tailnet') return AppResponse.ok({ status: 'approved', token: result.token });
    setDeviceCookie(res, result.token);
    // Перша сесія tailnet-пристрою живе за налаштуваннями входу точки «Tailscale».
    const context = { entry: 'tailnet' } as const;
    const login = this._entryLogin.effective(context);
    setSessionCookie(res, this._sessions.create(result.deviceId, login.idleMinutes, context).token, this._sessions.rememberMinutesOf(result.deviceId, login.rememberMinutes));
    return AppResponse.ok({ status: 'approved' });
  }

  /** «Нові пристрої: Заборонено» для точки, якою прийшов запит. Цей Mac входить паролем, а не сполученням. */
  private _requireNewDevices(req: Request) {
    const context = entryOfRequest(req, this._config.tailnetPort);
    if (context.entry !== 'local' && this._entryLogin.effective(context).newDevices === 'off') {
      throw new AppException(API_ERROR_CODES.unauthorized, 'New devices are not allowed on this entry point', HttpStatus.FORBIDDEN);
    }
  }
}
