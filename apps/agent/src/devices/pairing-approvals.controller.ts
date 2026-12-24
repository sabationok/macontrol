import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { DevicePairingApprovals } from '@macontrol/contracts';
import { AppResponse } from '../common/app-response';
import { API_ERROR_CODES, AppException } from '../common/app-exception';
import { PairingAnswerDto } from './dto/pairing-answer.dto';
import { PairingApprovalsService } from './services/pairing-approvals.service';

/**
 * Дозвіл нових пристроїв з Web UI, лише з сесією (і підписом у LAN). Право відповідати — за налаштуванням точки
 * входу браузера; Mac-аппка дозволяє своєю дією з Touch ID, не тут.
 */
@Controller('api/devices/approvals')
export class PairingApprovalsController {
  constructor(private readonly _approvals: PairingApprovalsService) {}

  @Get()
  list(@Req() req: Request): AppResponse<DevicePairingApprovals> {
    return AppResponse.ok(this._approvals.snapshot(req));
  }

  @Post('codes/reset')
  @HttpCode(HttpStatus.OK)
  resetCodes(@Req() req: Request): AppResponse<DevicePairingApprovals> {
    this._approvals.resetCodes(req);
    return AppResponse.ok(this._approvals.snapshot(req));
  }

  @Post(':requestId')
  @HttpCode(HttpStatus.OK)
  answer(@Req() req: Request, @Param('requestId') requestId: string, @Body() body: Partial<PairingAnswerDto>): AppResponse<{ answered: true }> {
    if (typeof body?.approve !== 'boolean') throw new AppException(API_ERROR_CODES.invalidCommand, 'approve must be true or false');
    this._approvals.answer(req, requestId, body.approve);
    return AppResponse.ok({ answered: true });
  }
}
