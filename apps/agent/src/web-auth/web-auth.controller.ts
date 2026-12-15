import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Post, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { WebSessionInfo, WebSignChallenge } from '@macontrol/contracts';
import { AppResponse } from '../common/app-response';
import { API_ERROR_CODES, AppException } from '../common/app-exception';
import { CurrentAuth } from '../auth/decorators/current-auth.decorator';
import { PreviewAllowed } from '../auth/decorators/preview-allowed.decorator';
import { ViewAllowed } from '../auth/decorators/view-allowed.decorator';
import { Principals } from '../auth/decorators/principals.decorator';
import { Protect } from '../auth/decorators/protect.decorator';
import { requestPath } from '../auth/helpers/request-path';
import type { AuthContext, AuthedRequest } from '../auth/types/principal.types';
import { AGENT_CONFIG, AgentConfig } from '../config/agent-config';
import { entryOfRequest } from './helpers/resolve-entry';
import { EntryLoginSettingsService } from './services/entry-login-settings.service';
import { clearSessionCookie, setSessionCookie } from './helpers/web-auth-cookies';
import { WebLoginDto } from './dto/web-login.dto';
import { SignInChallengesService } from './services/sign-in-challenges.service';
import { WebSessionsService } from './services/web-sessions.service';

const NO_SESSION: WebSessionInfo = { idleMinutes: null, expiresAt: null };

/** Вхід у Web UI. Сесію і її продовження на кожному запиті веде стратегія guard-а; тут — створення і вихід. */
/** Вхід, продовження і вихід працюють і в прев'ю: це сесія, а не дані Mac. */
@PreviewAllowed()
@Controller('api/auth')
export class WebAuthController {
  constructor(
    private readonly _challenges: SignInChallengesService,
    private readonly _sessions: WebSessionsService,
    private readonly _entryLogin: EntryLoginSettingsService,
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
  ) {}

  /**
   * Вхід підписом, крок 1: challenge `auth-by-sign` для цього пристрою. Пароль не їде нікуди: браузер рахує з нього
   * ключ сам і шле лише підпис. Лише сполучений пристрій (Tailscale: `mc_device`; LAN: заголовок `x-mc-device`).
   */
  @ViewAllowed()
  @Principals('web-device', 'web')
  @Post('challenge')
  @HttpCode(HttpStatus.OK)
  async challenge(@CurrentAuth() auth: AuthContext): Promise<AppResponse<WebSignChallenge>> {
    const principal = auth.principal;
    if (principal?.kind !== 'web' && principal?.kind !== 'web-device') throw new AppException(API_ERROR_CODES.unauthorized, 'Not a paired device', HttpStatus.FORBIDDEN);
    return AppResponse.ok(await this._challenges.issue(principal.deviceId));
  }

  /** Крок 2: підпис challenge → нова сесія. Стара сесія, якщо була, відкликається. Лише сполучений пристрій (`mc_device` / `x-mc-device`). */
  @ViewAllowed()
  @Principals('web-device', 'web')
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Req() req: AuthedRequest, @CurrentAuth() auth: AuthContext, @Body() body: Partial<WebLoginDto>, @Res({ passthrough: true }) res: Response): Promise<AppResponse<WebSessionInfo>> {
    const principal = auth.principal;
    if (principal?.kind !== 'web' && principal?.kind !== 'web-device') throw new AppException(API_ERROR_CODES.unauthorized, 'Not a paired device', HttpStatus.FORBIDDEN);
    // Правила входу беруться з налаштувань точки, якою справді прийшов запит; браузер їх не вибирає.
    const context = entryOfRequest(req, this._config.tailnetPort);
    const login = this._entryLogin.effective(context);
    // LAN: пристрій — той, чий підпис запиту щойно пройшов; Tailscale: той, кого назвала кука `mc_device`.
    const deviceId = req.protectedDevice ?? principal.deviceId;
    if (login.strategy !== 'none') {
      if (typeof body?.proof !== 'string') throw new AppException(API_ERROR_CODES.invalidCommand, 'proof is required');
      await this._challenges.verify(deviceId, body.proof);
    }
    if (principal.kind === 'web') this._sessions.revoke(principal.sessionId);
    const { token, session } = this._sessions.create(deviceId, login.idleMinutes, context);
    setSessionCookie(res, token, { rememberMinutes: this._sessions.rememberMinutesOf(deviceId, login.rememberMinutes), plain: this._plain(req) });
    return AppResponse.ok(WebSessionsService.info(session));
  }

  /** Shell gate перед рендером. Guard уже продовжив сесію; для agent (Bearer) сесії немає. */
  @Protect('plain')
  @Get('session')
  session(@CurrentAuth() auth: AuthContext): AppResponse<WebSessionInfo> {
    return AppResponse.ok(this._info(auth));
  }

  /** Активність у вкладці (≤ 1/хв): продовження робить guard, як і на будь-якому роуті. */
  @ViewAllowed()
  @Post('touch')
  @HttpCode(HttpStatus.OK)
  touch(@CurrentAuth() auth: AuthContext): AppResponse<WebSessionInfo> {
    return AppResponse.ok(this._info(auth));
  }

  /** Вихід: сесія відкликається, `mc_session` чиститься, пристрій лишається. */
  @ViewAllowed()
  @Principals('web', 'web-device')
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@Req() req: AuthedRequest, @CurrentAuth() auth: AuthContext, @Res({ passthrough: true }) res: Response): AppResponse<null> {
    if (auth.principal?.kind === 'web') this._sessions.revoke(auth.principal.sessionId);
    clearSessionCookie(res, this._plain(req));
    return AppResponse.ok(null);
  }

  /** Цей Mac і LAN ходять по простому http: кука без Secure. */
  private _plain(req: AuthedRequest): boolean {
    return requestPath(req, this._config.tailnetPort).type !== 'tailnet';
  }

  private _info(auth: AuthContext): WebSessionInfo {
    const principal = auth.principal;
    if (principal?.kind !== 'web') return NO_SESSION;
    // validate у guard-і щойно продовжив сесію: строк — від цього запиту.
    return this._sessions.info(principal.sessionId) ?? NO_SESSION;
  }
}
