import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { PREVIEW_HEADER } from '@macontrol/contracts';
import { API_ERROR_CODES, AppException } from '../common/app-exception';
import { PREVIEW_ALLOWED } from './decorators/preview-allowed.decorator';

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Web UI у режимі прев'ю шле заголовок `PREVIEW_HEADER` на кожен запит: сервер тоді лише читає. Клієнтський
 * інтерцептор і так не пускає дії; цей guard ловить усе, що пройшло повз нього. Прев'ю — режим власника, а не межа
 * доступу: без заголовка діють звичайні правила auth-guard-а.
 */
@Injectable()
export class PreviewGuard implements CanActivate {
  constructor(private readonly _reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;
    const req = context.switchToHttp().getRequest<Request>();
    if (req.headers[PREVIEW_HEADER] !== '1' || READ_METHODS.has(req.method)) return true;
    if (this._reflector.getAllAndOverride<boolean>(PREVIEW_ALLOWED, [context.getHandler(), context.getClass()])) return true;
    throw new AppException(API_ERROR_CODES.previewReadonly, "У режимі прев'ю сервер лише віддає дані", HttpStatus.FORBIDDEN);
  }
}
