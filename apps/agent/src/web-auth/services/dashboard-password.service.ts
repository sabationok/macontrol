import { HttpStatus, Injectable, OnModuleInit } from '@nestjs/common';
import { Subject } from 'rxjs';
import { API_ERROR_CODES, AppException } from '../../common/app-exception';
import { AppSecretsService } from '../../secrets';
import { LOGIN_MAX_FAILURES, LOGIN_WINDOW_MS, MIN_PASSWORD_LENGTH } from '../constants/web-auth';
import { hashPassword, isPasswordHash, verifyPassword } from '../helpers/password-hash';
import { LoginFailuresRepository } from '../repositories/login-failures.repository';
import type { PasswordEvent } from '../types/password-event.types';

const PASSWORD_ENV = 'MACONTROL_DASHBOARD_PASSWORD';

/**
 * Пароль Web UI з «Ключів аппки» (`MACONTROL_DASHBOARD_PASSWORD`). У `secrets.env` лежить лише scrypt-хеш; з env /
 * Envify можна дати і хеш, і відкритий текст. Ліміт спроб на пристрій — у SQLite, тож рестарт його не скидає.
 */
@Injectable()
export class DashboardPasswordService implements OnModuleInit {
  readonly events$ = new Subject<PasswordEvent>();

  constructor(
    private readonly _secrets: AppSecretsService,
    private readonly _failures: LoginFailuresRepository,
  ) {}

  /** Пароль, збережений на Mac відкритим текстом до цієї версії, переписується хешем. */
  onModuleInit() {
    const stored = this._stored;
    const source = this._secrets.keys.find((key) => key.name === PASSWORD_ENV)?.source;
    if (source === 'file' && stored && !isPasswordHash(stored)) this._secrets.save(new Map([['dashboardPassword', hashPassword(stored)]]));
  }

  get isSet(): boolean {
    const stored = this._stored;
    return !!stored && (isPasswordHash(stored) || stored.length >= MIN_PASSWORD_LENGTH);
  }

  /** Новий пароль з Mac (Touch ID уже підтверджено): на диск іде хеш, ліміти спроб скидаються. */
  set(password: string) {
    if (password.length < MIN_PASSWORD_LENGTH) throw new Error(`Пароль — щонайменше ${MIN_PASSWORD_LENGTH} символів`);
    this._secrets.save(new Map([['dashboardPassword', hashPassword(password)]]));
    // Усі записи: будь-який ISO-час більший за порожній рядок.
    this._failures.delete({ failedAfter: '' });
    this.events$.next({ type: 'changed' });
  }

  /** Кидає PASSWORD_NOT_SET / TOO_MANY_ATTEMPTS / INVALID_PASSWORD; успіх скидає лічильник пристрою. */
  verify(deviceId: number, given: string) {
    if (!this.isSet) {
      throw new AppException(API_ERROR_CODES.passwordNotSet, 'Dashboard password is not set on the Mac', HttpStatus.CONFLICT);
    }
    const now = Date.now();
    const windowStart = new Date(now - LOGIN_WINDOW_MS).toISOString();
    this._failures.delete({ failedBefore: windowStart });
    const recent = this._failures.count({ deviceId, failedAfter: windowStart });
    if (recent >= LOGIN_MAX_FAILURES) {
      throw new AppException(API_ERROR_CODES.tooManyAttempts, 'Too many attempts, try again later', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (verifyPassword(this._stored ?? '', given)) {
      this._failures.delete({ deviceId });
      return;
    }
    this._failures.create({ deviceId, failedAt: new Date(now).toISOString() });
    if (recent + 1 === LOGIN_MAX_FAILURES) this.events$.next({ type: 'locked', deviceId, failures: recent + 1 });
    throw new AppException(API_ERROR_CODES.invalidPassword, 'Wrong password', HttpStatus.UNAUTHORIZED);
  }

  private get _stored(): string | null {
    return this._secrets.get('dashboardPassword');
  }
}
