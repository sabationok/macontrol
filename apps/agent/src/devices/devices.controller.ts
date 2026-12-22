import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Inject, Param, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { AccessPathInfo, DeviceLocalLogin, DevicePairingCodeStart, DevicePairingPoll } from '@macontrol/contracts';
import { AppResponse } from '../common/app-response';
import { API_ERROR_CODES, AppException } from '../common/app-exception';
import type { AuthedRequest } from '../auth/types/principal.types';
import { PairByProviderDto } from './dto/pair-by-provider.dto';
import { Protect } from '../auth/decorators/protect.decorator';
import { PublicRoute } from '../auth/decorators/public-route.decorator';
import { isDirectLoopback, requestPath } from '../auth/helpers/request-path';
import { AGENT_CONFIG, type AgentConfig } from '../config/agent-config';
import { DashboardPasswordService, entryOfRequest, EntryLoginSettingsService, setDeviceCookie, setSessionCookie, WebSessionsService } from '../web-auth';
import { isDevicePublicKey } from '@macontrol/channel';
import { LocalLoginDto } from './dto/local-login.dto';
import { PairDeviceDto } from './dto/pair-device.dto';
import { PairingService } from './services/pairing.service';

/**
 * Без токена. Tailscale пускає лише власника tailnet. LAN: у пристрою ще немає ключа на сервері, тож `pair` і `pair/:requestId`
 * без підпису (`@Protect('plain')`); код живе хвилини, `requestId` знає лише пристрій. Вхід паролем без сполучення — лише
 * з браузера на цьому Mac.
 */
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
  @Protect('plain')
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
   * Вхід паролем Web UI з браузера на цьому Mac, без сполучення: пароль той самий, що й для Tailscale. Дає
   * сесію (кука `mc_session`, без Secure: простий http на loopback). З інших адрес і через тунелі — 403.
   */
  @PublicRoute()
  @Protect('plain')
  @Post('local-login')
  @HttpCode(HttpStatus.OK)
  async localLogin(
    @Req() req: Request,
    @Body() body: Partial<LocalLoginDto>,
    @Res({ passthrough: true }) res: Response,
    @Headers('user-agent') userAgent?: string,
  ): Promise<AppResponse<DeviceLocalLogin>> {
    if (!isDirectLoopback(req, this._config.tailnetPort)) {
      throw new AppException(API_ERROR_CODES.unauthorized, 'Password login without pairing works only from this Mac', HttpStatus.FORBIDDEN);
    }
    if (typeof body?.password !== 'string' || !body.password) throw new AppException(API_ERROR_CODES.invalidCommand, 'password is required');
    const deviceId = this._pairing.localBrowserDevice(userAgent ?? null);
    await this._password.verifyPlain(deviceId, body.password);
    this._startSession(req, res, deviceId);
    return AppResponse.ok({ deviceId });
  }

  /**
   * «Сполучити кодом» для пристрою без камери: сторінка показує короткий код і чекає, Mac показує його в «Це ви?».
   * Лише LAN і цей Mac: tailnet сполучається своїм QR. Далі те саме опитування `pair/:requestId`.
   */
  @PublicRoute()
  @Protect('plain')
  @Post('pair/code')
  @HttpCode(HttpStatus.OK)
  pairByCode(@Req() req: Request, @Body() body: Partial<PairDeviceDto>, @Headers('user-agent') userAgent?: string): AppResponse<DevicePairingCodeStart> {
    if (requestPath(req, this._config.tailnetPort).type === 'tailnet') {
      throw new AppException(API_ERROR_CODES.unauthorized, 'Pair through the tailnet QR', HttpStatus.FORBIDDEN);
    }
    this._requireNewDevices(req);
    const publicKey = isDevicePublicKey(body?.key) ? body.key : null;
    if (!publicKey) throw new AppException(API_ERROR_CODES.invalidCommand, 'Device key required', HttpStatus.BAD_REQUEST);
    return AppResponse.ok(this._pairing.requestByCode(userAgent ?? null, req.socket.remoteAddress ?? '', publicKey));
  }

  /** Почати сполучення через адаптер підтвердження, тільки після перевірки Tailscale guard. */
  @PublicRoute()
  @Protect('plain')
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

  /**
   * Вхід власника tailnet без підтверджень: TailscaleStrategy вже перевірила, що serve увімкнений і запит від власника.
   * Браузер без `mc_device` отримує новий пристрій і сесію; зі своїм пристроєм — лише нову сесію.
   */
  @PublicRoute()
  @Protect('plain')
  @Post('tailnet/enter')
  @HttpCode(HttpStatus.OK)
  tailnetEnter(@Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response, @Headers('user-agent') userAgent?: string): AppResponse<{ status: 'approved' }> {
    if (req.auth?.strategy !== 'tailscale') {
      throw new AppException(API_ERROR_CODES.unauthorized, 'Tailnet entry requires Tailscale', HttpStatus.FORBIDDEN);
    }
    const principal = req.auth.principal;
    if (principal?.kind === 'web') return AppResponse.ok({ status: 'approved' });
    if (principal?.kind === 'web-device') {
      this._startSession(req, res, principal.deviceId);
      return AppResponse.ok({ status: 'approved' });
    }
    this._requireNewDevices(req);
    const { deviceId, token } = this._pairing.tailnetOwnerDevice(userAgent ?? null);
    setDeviceCookie(res, token);
    this._startSession(req, res, deviceId);
    return AppResponse.ok({ status: 'approved' });
  }

  /** Код з QR міняється на запит, який чекає «Дозволити» на Mac. */
  @PublicRoute()
  @Protect('plain')
  @Post('pair')
  pair(@Req() req: Request, @Body() body: PairDeviceDto, @Headers('user-agent') userAgent?: string): AppResponse<{ requestId: string }> {
    // Код приймається лише тим шляхом, яким прийшов запит: локальний QR не діє через tailnet.
    this._requireNewDevices(req);
    const via = requestPath(req, this._config.tailnetPort).type === 'tailnet' ? 'tailnet' : 'local';
    const publicKey = via === 'local' ? (isDevicePublicKey(body?.key) ? body.key : null) : null;
    if (via === 'local' && !publicKey) throw new AppException(API_ERROR_CODES.invalidCommand, 'Device key required', HttpStatus.BAD_REQUEST);
    const code = typeof body?.code === 'string' ? body.code : null;
    const requestId = code ? this._pairing.request({ code, userAgent: userAgent ?? null, via, publicKey }) : null;
    if (!requestId) throw new AppException(API_ERROR_CODES.pairingExpired, 'Pairing code expired or invalid', HttpStatus.UNAUTHORIZED);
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
  poll(@Req() req: Request, @Param('requestId') requestId: string, @Res({ passthrough: true }) res: Response): AppResponse<DevicePairingPoll> {
    const result = this._pairing.poll(requestId);
    if (result.status !== 'approved') return AppResponse.ok({ status: result.status });
    // Перша сесія живе за налаштуваннями входу точки, якою прийшов пристрій.
    const tailnet = result.via === 'tailnet';
    this._startSession(req, res, result.deviceId);
    if (!tailnet) return AppResponse.ok({ status: 'approved', deviceId: result.deviceId });
    setDeviceCookie(res, result.token);
    return AppResponse.ok({ status: 'approved' });
  }

  /** Перша сесія пристрою: час життя з налаштувань входу точки, кука без Secure поза tailnet. */
  private _startSession(req: Request, res: Response, deviceId: number) {
    const context = entryOfRequest(req, this._config.tailnetPort);
    const login = this._entryLogin.effective(context);
    const token = this._sessions.create(deviceId, login.idleMinutes, context).token;
    setSessionCookie(res, token, {
      rememberMinutes: this._sessions.rememberMinutesOf(deviceId, login.rememberMinutes),
      plain: requestPath(req, this._config.tailnetPort).type !== 'tailnet',
    });
  }

  /** «Нові пристрої: Заборонено» для точки, якою прийшов запит. Цей Mac входить паролем, а не сполученням. */
  private _requireNewDevices(req: Request) {
    const context = entryOfRequest(req, this._config.tailnetPort);
    if (context.entry !== 'local' && this._entryLogin.effective(context).newDevices === 'off') {
      throw new AppException(API_ERROR_CODES.unauthorized, 'New devices are not allowed on this entry point', HttpStatus.FORBIDDEN);
    }
  }
}
