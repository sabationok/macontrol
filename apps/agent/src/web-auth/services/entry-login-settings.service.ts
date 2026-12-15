import { HttpStatus, Injectable } from '@nestjs/common';
import type { SettingValue } from '@macontrol/contracts';
import { Subject } from 'rxjs';
import { API_ERROR_CODES, AppException } from '../../common/app-exception';
import { SettingsService } from '../../settings/settings.service';
import {
  DEFAULT_STRATEGY,
  DEVICES_NEW_KEY,
  ENTRY_LOGIN_MODULE,
  IDLE_DEFAULT_MINUTES,
  IDLE_MAX_MINUTES,
  IDLE_MIN_MINUTES,
  LOGIN_IDLE_KEY,
  LOGIN_REMEMBER_KEY,
  LOGIN_STRATEGIES,
  LOGIN_STRATEGY_KEY,
  NEW_DEVICES_MODES,
  REMEMBER_DEFAULT_MINUTES,
  REMEMBER_MAX_MINUTES,
  REMEMBER_MIN_MINUTES,
  type EntryLoginKey,
  type LoginStrategy,
  type NewDevicesMode,
} from '../constants/entry-login';
import type { SaveEntryLoginDto } from '../dto/save-entry-login.dto';
import { variantOf } from '../helpers/entry-variant';
import type { EntryContext, EntryLogin } from '../types/entry-login.types';

/**
 * Налаштування входу на кожну точку: реєстр ключів з варіантами, кожен варіант — окреме збережене значення
 * `<key>.<variant>`, чого немає — значення за замовчуванням. Входи, guard-и і сторінка читають лише тут.
 */
@Injectable()
export class EntryLoginSettingsService {
  /** Нові значення збережено: сторінки перечитують `live`. */
  readonly changed$ = new Subject<void>();

  constructor(private readonly _settings: SettingsService) {}

  /** Значення одного ключа для варіанта; збережене чи типове. */
  settingFor(key: EntryLoginKey, context: EntryContext): SettingValue {
    const stored = this._settings.get(ENTRY_LOGIN_MODULE, `${key}.${variantOf(context)}`);
    return stored ?? this._default(key, context);
  }

  effective(context: EntryContext): EntryLogin {
    return {
      strategy: this.settingFor(LOGIN_STRATEGY_KEY, context) as LoginStrategy,
      rememberMinutes: Number(this.settingFor(LOGIN_REMEMBER_KEY, context)),
      idleMinutes: Number(this.settingFor(LOGIN_IDLE_KEY, context)),
      newDevices: this.settingFor(DEVICES_NEW_KEY, context) as NewDevicesMode,
    };
  }

  /** Типове значення ключа для підпису «… — за замовчуванням». */
  defaultFor(key: EntryLoginKey, context: EntryContext): SettingValue {
    return this._default(key, context);
  }

  /** Перевіряє і зберігає. `none` лише для цього Mac; для нього ж «нові пристрої» не діють. Помилка — 400 з поясненням. */
  save(dto: SaveEntryLoginDto) {
    const variant = variantOf(dto);
    if (dto.strategy !== undefined) {
      if (!(LOGIN_STRATEGIES as readonly string[]).includes(dto.strategy)) throw this._invalid('Невідома стратегія входу');
      if (dto.strategy === 'none' && dto.entry !== 'local') throw this._invalid('Вхід без пароля дозволений лише на цьому Mac');
      this._settings.set(ENTRY_LOGIN_MODULE, `${LOGIN_STRATEGY_KEY}.${variant}`, dto.strategy);
    }
    if (dto.rememberMinutes !== undefined) {
      const minutes = Number(dto.rememberMinutes);
      if (!Number.isInteger(minutes) || (minutes !== 0 && (minutes < REMEMBER_MIN_MINUTES || minutes > REMEMBER_MAX_MINUTES))) {
        throw this._invalid('Пам’ятати вхід можна від 1 години до 90 днів');
      }
      this._settings.set(ENTRY_LOGIN_MODULE, `${LOGIN_REMEMBER_KEY}.${variant}`, minutes);
    }
    if (dto.idleMinutes !== undefined) {
      const minutes = Number(dto.idleMinutes);
      if (!Number.isInteger(minutes) || (minutes !== 0 && (minutes < IDLE_MIN_MINUTES || minutes > IDLE_MAX_MINUTES))) {
        throw this._invalid('Бездіяльність — від 1 хвилини до 24 годин');
      }
      this._settings.set(ENTRY_LOGIN_MODULE, `${LOGIN_IDLE_KEY}.${variant}`, minutes);
    }
    if (dto.newDevices !== undefined) {
      if (!(NEW_DEVICES_MODES as readonly string[]).includes(dto.newDevices)) throw this._invalid('Невідомий спосіб для нових пристроїв');
      if (dto.entry === 'local') throw this._invalid('Для цього Mac нові пристрої не діють');
      this._settings.set(ENTRY_LOGIN_MODULE, `${DEVICES_NEW_KEY}.${variant}`, dto.newDevices);
    }
    this.changed$.next();
  }

  private _default(key: EntryLoginKey, context: EntryContext): SettingValue {
    switch (key) {
      case LOGIN_STRATEGY_KEY:
        return DEFAULT_STRATEGY[context.entry];
      case LOGIN_REMEMBER_KEY:
        return REMEMBER_DEFAULT_MINUTES;
      case LOGIN_IDLE_KEY:
        return IDLE_DEFAULT_MINUTES;
      default:
        return context.entry === 'local' ? 'off' : 'code';
    }
  }

  private _invalid(message: string) {
    return new AppException(API_ERROR_CODES.invalidCommand, message, HttpStatus.BAD_REQUEST);
  }
}
