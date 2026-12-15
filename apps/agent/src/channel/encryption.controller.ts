import { Controller, Get, Inject, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { ProtectionConfig } from '@macontrol/channel';
import { Protect } from '../auth/decorators/protect.decorator';
import { PublicRoute } from '../auth/decorators/public-route.decorator';
import { requestPath } from '../auth/helpers/request-path';
import { AppResponse } from '../common/app-response';
import { AGENT_CONFIG, type AgentConfig } from '../config/agent-config';
import { ProtectionConfigService } from './services/protection-config.service';

/** Конфіг захисту для браузера: лише LAN; Mac і tailnet захищає свій шлях, там `null`. */
@Controller('api/encryption')
export class EncryptionController {
  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _protection: ProtectionConfigService,
  ) {}

  @PublicRoute()
  @Protect('plain')
  @Get()
  get(@Req() req: Request): AppResponse<ProtectionConfig | null> {
    return AppResponse.ok(requestPath(req, this._config.tailnetPort).type === 'lan' ? this._protection.config() : null);
  }
}
