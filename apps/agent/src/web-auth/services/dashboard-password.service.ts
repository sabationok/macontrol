import { HttpStatus, Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';
import { createCredential, decodeBase64Url, deriveKeyPair, derivePasswordRoot, type PasswordCredential } from 'auth-by-sign';
import { API_ERROR_CODES, AppException } from '../../common/app-exception';
import { AppSecretsService } from '../../secrets';
import { SecurityLevelService } from '../../security';
import { LOGIN_MAX_FAILURES, LOGIN_WINDOW_MS } from '../constants/web-auth';
import { decodeOwnerCredential, encodeOwnerCredential, isLegacyPasswordHash } from '../helpers/owner-credential';
import { LoginFailuresRepository } from '../repositories/login-failures.repository';
import type { PasswordEvent } from '../types/password-event.types';

/**
 * Пароль Web UI з «Ключів аппки» (`MACONTROL_DASHBOARD_PASSWORD`). Вхід — підписом (`auth-by-sign`): у secrets.env на
 * Mac лежить лише credential (публічний ключ, сіль, ітерації), пароль не їде мережею і не лежить на диску. З env /
 * Envify можна дати і відкритий текст: credential з нього рахується при першому входi і живе в пам'яті. Старий
 * scrypt-хеш credential не дає: такий пароль вважається незаданим, його задають на Mac знову. Ліміт спроб на
 * пристрій — у SQLite, тож рестарт його не скидає.
 */
@Injectable()
export class DashboardPasswordService {
  readonly events$ = new Subject<PasswordEvent>();
  /** Credential з відкритого пароля env / Envify: рахується раз на значення (PBKDF2 600 000 — це секунда). */
  private _derived: { from: string; credential: Promise<PasswordCredential> } | null = null;

  constructor(
    private readonly _secrets: AppSecretsService,
    private readonly _failures: LoginFailuresRepository,
    private readonly _level: SecurityLevelService,
  ) {}

  get isSet(): boolean {
    const stored = this._stored;
    if (!stored) return false;
    if (decodeOwnerCredential(stored)) return true;
    // Довжину не міряємо: рівень безпеки діє лише на новий пароль, а задані раніше лишаються чинними.
    return !isLegacyPasswordHash(stored);
  }

  /** Новий пароль з Mac (Touch ID уже підтверджено): на диск іде credential, ліміти спроб скидаються. */
  async set(password: string): Promise<void> {
    const minLength = this._level.passwordMinLength();
    if (password.length < minLength) throw new Error(`Пароль — щонайменше ${minLength} символів`);
    const credential = await createCredential(password);
    this._secrets.save(new Map([['dashboardPassword', encodeOwnerCredential(credential)]]));
    // Усі записи: будь-який ISO-час більший за порожній рядок.
    this._failures.delete({ failedAfter: '' });
    this.events$.next({ type: 'changed' });
  }

  /** Credential для challenge і перевірки; кидає PASSWORD_NOT_SET. */
  async credential(): Promise<PasswordCredential> {
    const stored = this._stored;
    const decoded = stored ? decodeOwnerCredential(stored) : null;
    if (decoded) return decoded;
    if (!stored || !this.isSet) {
      throw new AppException(API_ERROR_CODES.passwordNotSet, 'Dashboard password is not set on the Mac', HttpStatus.CONFLICT);
    }
    if (this._derived?.from !== stored) this._derived = { from: stored, credential: createCredential(stored) };
    return this._derived.credential;
  }

  /**
   * Вхід паролем з браузера на цьому Mac (loopback, пароль не виходить за межі Mac): ключ рахується з відкритого
   * пароля тим самим KDF і порівнюється з публічним ключем credential. Ліміт спроб той самий, що і в підпису.
   */
  async verifyPlain(deviceId: number, given: string): Promise<void> {
    const credential = await this.credential();
    this.checkAttempts(deviceId);
    const root = await derivePasswordRoot(given, decodeBase64Url(credential.salt), credential.iterations);
    try {
      const { publicKey } = await deriveKeyPair(root);
      this.recordAttempt(deviceId, publicKey === credential.publicKey);
    } finally {
      root.fill(0);
    }
  }

  /** До перевірки підпису: кидає TOO_MANY_ATTEMPTS, якщо пристрій вичерпав спроби. */
  checkAttempts(deviceId: number): void {
    const windowStart = new Date(Date.now() - LOGIN_WINDOW_MS).toISOString();
    this._failures.delete({ failedBefore: windowStart });
    if (this._failures.count({ deviceId, failedAfter: windowStart }) >= LOGIN_MAX_FAILURES) {
      throw new AppException(API_ERROR_CODES.tooManyAttempts, 'Too many attempts, try again later', HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  /** Результат перевірки підпису: успіх скидає лічильник пристрою, невдача рахується і кидає INVALID_PASSWORD. */
  recordAttempt(deviceId: number, ok: boolean): void {
    if (ok) {
      this._failures.delete({ deviceId });
      return;
    }
    const windowStart = new Date(Date.now() - LOGIN_WINDOW_MS).toISOString();
    this._failures.create({ deviceId, failedAt: new Date().toISOString() });
    const failures = this._failures.count({ deviceId, failedAfter: windowStart });
    if (failures === LOGIN_MAX_FAILURES) this.events$.next({ type: 'locked', deviceId, failures });
    throw new AppException(API_ERROR_CODES.invalidPassword, 'Wrong password', HttpStatus.UNAUTHORIZED);
  }

  private get _stored(): string | null {
    return this._secrets.get('dashboardPassword');
  }
}
