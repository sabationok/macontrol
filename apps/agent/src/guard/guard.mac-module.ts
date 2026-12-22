import { Injectable } from '@nestjs/common';
import type { UiPage } from '@macontrol/contracts';
import type { ModuleManifest } from '../modules/types/module-manifest';
import { GUARD_MODULE, GUARD_SETTING_DEFINITIONS } from './constants/guard-settings';

/** Модуль «Guard»: лише власні налаштування охорони воркера. Сторінок поки немає. */
@Injectable()
export class GuardMacModule implements ModuleManifest {
  readonly id = GUARD_MODULE;
  readonly title = 'Guard';
  readonly description = 'Охорона змін macOS у воркері: таймаут без звістки від сервера.';
  readonly icon = { symbol: 'shield', tone: 'orange' } as const;
  readonly permissions: ModuleManifest['permissions'] = [];
  readonly settings = GUARD_SETTING_DEFINITIONS;

  pages(): UiPage[] {
    return [];
  }
}
