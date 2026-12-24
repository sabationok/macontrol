import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';
import { API_ERROR_CODES, AppException } from '../../common/app-exception';
import { AGENT_CONFIG, type AgentConfig } from '../../config/agent-config';
import { SettingsService } from '../../settings/settings.service';
import { SECURITY_LEVEL_KEY, SECURITY_LEVELS } from '../constants/security-level';
import { SECURITY_MODULE } from '../constants/security';
import type { SecurityLevel, SecurityLevelDef } from '../types/security-level.types';

/**
 * Рівень безпеки аппки: збережений вибір (`security.level`) або типовий для stage. Від нього залежить мінімальна
 * довжина пароля Web UI; змінює його лише Mac (SecurityBot).
 */
@Injectable()
export class SecurityLevelService {
  readonly changed$ = new Subject<void>();

  constructor(
    private readonly _settings: SettingsService,
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
  ) {}

  /** Типовий рівень цього stage. */
  defaultLevel(): SecurityLevelDef {
    return this._def(this._config.securityLevel);
  }

  /** Поточний рівень: збережений, а якщо його нема чи він невідомий — типовий. */
  level(): SecurityLevelDef {
    const stored = this._settings.get(SECURITY_MODULE, SECURITY_LEVEL_KEY);
    return SECURITY_LEVELS.find((item) => item.value === stored) ?? this.defaultLevel();
  }

  /** Мінімальна довжина нового пароля Web UI на поточному рівні. */
  passwordMinLength(): number {
    return this.level().passwordMinLength;
  }

  set(value: string) {
    const def = SECURITY_LEVELS.find((item) => item.value === value);
    if (!def) throw new AppException(API_ERROR_CODES.invalidCommand, `Невідомий рівень: ${value}`, HttpStatus.BAD_REQUEST);
    this._settings.set(SECURITY_MODULE, SECURITY_LEVEL_KEY, def.value);
    this.changed$.next();
  }

  private _def(value: SecurityLevel): SecurityLevelDef {
    return SECURITY_LEVELS.find((item) => item.value === value) ?? SECURITY_LEVELS[0];
  }
}
