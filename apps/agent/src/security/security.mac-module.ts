import { Injectable } from '@nestjs/common';
import type { UiPage } from '@macontrol/contracts';
import type { MacModule } from '../modules/types/mac-module';
import { SECURITY_MODULE } from './constants/security';
import { buildChannelPages, buildSecurityPage } from './pages/security-page';
import { SecurityPolicyService } from './services/security-policy.service';

/** Модуль «Безпека»: що з якого каналу дозволено. Сторінка й зміни — лише на Mac. */
@Injectable()
export class SecurityMacModule implements MacModule {
  readonly id = SECURITY_MODULE;
  readonly title = 'Безпека';
  readonly description = 'Які команди дозволено з кожного каналу: Tailscale, webhooxy, бота Telegram, LAN.';
  readonly icon = { symbol: 'lock.shield.fill', tone: 'accent' } as const;
  readonly permissions: MacModule['permissions'] = [];
  readonly settings: MacModule['settings'] = [];

  constructor(private readonly _policy: SecurityPolicyService) {}

  pages(): UiPage[] {
    return [buildSecurityPage(this._policy), ...buildChannelPages(this._policy)];
  }
}
