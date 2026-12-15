import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { API_ERROR_CODES, AppException } from '../common/app-exception';
import { PairingService } from '../devices/services/pairing.service';
import { PUBLIC_ROUTE } from './decorators/public-route.decorator';
import { VIEW_ALLOWED } from './decorators/view-allowed.decorator';
import type { AuthedRequest } from './types/principal.types';

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Пристрій без «Керування» (сполучений чужим профілем, поки власник не ввімкнув перемикач на Mac) читає, але не пише.
 * Записи — будь-які не-читальні запити, крім `@PublicRoute` (сполучення, вхід з цього Mac) і `@ViewAllowed` (вхід,
 * продовження, вихід із вебсесії). Клієнт про це знає з `session.control`, але сервер відмовляє незалежно від нього.
 * Агент (Mac-аппка, розробка) не має `device` / `web` principal, тож його не зачіпає.
 */
@Injectable()
export class ControlGuard implements CanActivate {
  constructor(
    private readonly _reflector: Reflector,
    private readonly _pairing: PairingService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const principal = req.auth?.principal;
    if (!principal || (principal.kind !== 'web' && principal.kind !== 'web-device')) return true;
    if (READ_METHODS.has(req.method)) return true;
    const targets = [context.getHandler(), context.getClass()];
    if (this._reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, targets)) return true;
    if (this._reflector.getAllAndOverride<boolean>(VIEW_ALLOWED, targets)) return true;
    if (this._pairing.controlAllowed(principal.deviceId)) return true;
    throw new AppException(API_ERROR_CODES.deviceViewOnly, 'Цей пристрій лише для перегляду', HttpStatus.FORBIDDEN);
  }
}
