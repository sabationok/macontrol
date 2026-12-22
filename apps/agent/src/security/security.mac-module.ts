import { Injectable } from '@nestjs/common';
import {
  CONNECTION_TYPE_DICT,
  type UiPage,
} from '@macontrol/contracts';
import { ConnectionsRegistry } from '../connections';
import type { ModuleManifest, ModuleDictionaries } from '../modules/types/module-manifest';
import { SECURITY_MODULE } from './constants/security';
import { buildChannelPages, buildSecurityPage } from './pages/security-page';
import { SecurityLevelService } from './services/security-level.service';
import { SecurityPolicyService } from './services/security-policy.service';

/** Модуль «Безпека»: що з якого каналу дозволено. Сторінка й зміни — лише на Mac. */
@Injectable()
export class SecurityMacModule implements ModuleManifest {
  readonly id = SECURITY_MODULE;
  readonly title = 'Безпека';
  readonly description = 'Які команди дозволено з кожного каналу: Tailscale, Webhooxy, бота Telegram, LAN.';
  readonly icon = { symbol: 'lock.shield.fill', tone: 'accent' } as const;
  readonly permissions: ModuleManifest['permissions'] = [];
  readonly settings: ModuleManifest['settings'] = [];

  constructor(
    private readonly _policy: SecurityPolicyService,
    private readonly _level: SecurityLevelService,
    private readonly _connections: ConnectionsRegistry,
  ) {}

  pages(): UiPage[] {
    return [buildSecurityPage(this._policy, { value: this._level.level().value, defaultLabel: this._level.defaultLevel().label }), ...buildChannelPages(this._policy)];
  }

  /** Довідники з'єднань (`security.connection.type`, `security.connection.provider`): типи (підписи з contracts) і зареєстровані провайдери (з реєстру); сервер шле їх клієнтам. */
  dicts(): ModuleDictionaries {
    return {
      options: {
        'connection.type': this._connections.types().map((type) => ({ value: type, label: CONNECTION_TYPE_DICT[type].label })),
        'connection.provider': this._connections.providers().map((provider) => ({ value: provider.id, label: provider.label })),
      },
    };
  }
}
