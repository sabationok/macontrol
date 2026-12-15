import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { WebLoginBody, WebSessionInfo } from '@macontrol/contracts';
import { AppResponse } from '../common/app-response';
import { API_ERROR_CODES, AppException } from '../common/app-exception';
import { CurrentAuth } from '../auth/decorators/current-auth.decorator';
import { PreviewAllowed } from '../auth/decorators/preview-allowed.decorator';
import { ViewAllowed } from '../auth/decorators/view-allowed.decorator';
import { Principals } from '../auth/decorators/principals.decorator';
import type { AuthContext } from '../auth/types/principal.types';
import { AGENT_CONFIG, AgentConfig } from '../config/agent-config';
import { entryOfRequest } from './helpers/resolve-entry';
import { EntryLoginSettingsService } from './services/entry-login-settings.service';
import { clearSessionCookie, setSessionCookie } from './helpers/web-auth-cookies';
import { DashboardPasswordService } from './services/dashboard-password.service';
import { WebSessionsService } from './services/web-sessions.service';

const NO_SESSION: WebSessionInfo = { idleMinutes: null, expiresAt: null };

/** Вхід у Web UI. Сесію і її продовження на кожному запиті веде стратегія guard-а; тут — створення і вихід. */
/** Вхід, продовження і вихід працюють і в прев'ю: це сесія, а не дані Mac. */
@PreviewAllowed()
@Controller('api/auth')
export class WebAuthController {
  constructor(
    private readonly _password: DashboardPasswordService,
    private readonly _sessions: WebSessionsService,
    private readonly _entryLogin: EntryLoginSettingsService,
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
  ) {}

  /** Лише сполучений пристрій (`mc_device`). Стара сесія, якщо була, відкликається. */
  @ViewAllowed()
  @Principals('web-device', 'web')
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@CurrentAuth() auth: AuthContext, @Req() req: Request, @Body() body: Partial<WebLoginBody>, @Res({ passthrough: true }) res: Response): AppResponse<WebSessionInfo> {
    const principal = auth.principal;
    if (principal?.kind !== 'web' && principal?.kind !== 'web-device') throw new AppException(API_ERROR_CODES.unauthorized, 'Not a paired device', HttpStatus.FORBIDDEN);
    // Правила входу беруться з налаштувань точки, якою справді прийшов запит; браузер їх не вибирає.
    const context = entryOfRequest(req, this._config.tailnetPort);
    const login = this._entryLogin.effective(context);
    if (login.strategy !== 'none') {
      if (typeof body?.password !== 'string') throw new AppException(API_ERROR_CODES.invalidCommand, 'password is required');
      this._password.verify(principal.deviceId, body.password);
    }
    if (principal.kind === 'web') this._sessions.revoke(principal.sessionId);
    const { token, session } = this._sessions.create(principal.deviceId, login.idleMinutes, context);
    setSessionCookie(res, token, this._sessions.rememberMinutesOf(principal.deviceId, login.rememberMinutes));
    return AppResponse.ok(WebSessionsService.info(session));
  }

  /** Shell gate перед рендером. Guard уже продовжив сесію; для agent / device (Bearer) сесії немає. */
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

  /** Вихід: сесія відкликається, `mc_session` чиститься, `mc_device` лишається. */
  @ViewAllowed()
  @Principals('web', 'web-device')
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@CurrentAuth() auth: AuthContext, @Res({ passthrough: true }) res: Response): AppResponse<null> {
    if (auth.principal?.kind === 'web') this._sessions.revoke(auth.principal.sessionId);
    clearSessionCookie(res);
    return AppResponse.ok(null);
  }

  private _info(auth: AuthContext): WebSessionInfo {
    const principal = auth.principal;
    if (principal?.kind !== 'web') return NO_SESSION;
    // validate у guard-і щойно продовжив сесію: строк — від цього запиту.
    return this._sessions.info(principal.sessionId) ?? NO_SESSION;
  }
}
