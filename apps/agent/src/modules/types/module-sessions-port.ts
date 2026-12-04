import type { SessionPhase, SettingValue } from '@macontrol/contracts';
import type { ModuleSource } from './module-source';

/** Сесія модуля для стейту і сторінок: кінець — null на паузі, тоді є залишок. */
export interface ModuleSessionView {
  startedAt: string;
  /** ISO кінця (Awake — `until`, Sleeper — `sleepAt`); на паузі null. */
  endsAt: string | null;
  phase: SessionPhase;
  pausedAt: string | null;
  remainingSeconds: number | null;
}

/** Перевизначення налаштування сесії: модуль, ключ значення (`<key>Battery` — для акумулятора) і значення. */
export interface SessionOverrideWrite {
  module: string;
  key: string;
  value: SettingValue;
}

/**
 * Сесії модулів (Awake, Sleeper) для реєстру модулів: веде їх MacSessionsService і реєструє себе на старті
 * (`ModulesService.registerSessions`), бо він сам залежить від реєстру. Без нього (стара аппка веде сесії сама)
 * пауза і перевизначення для сесії недоступні.
 */
export interface ModuleSessionsPort {
  /** id модулів, чиї сесії веде порт. */
  readonly modules: readonly string[];
  /** Сесія модуля; null — її немає. */
  session(module: string): ModuleSessionView | null;
  /** Перевизначення для ключа значення: сесії (є сесія) або чернетки наступної; undefined — немає. */
  override(module: string, key: string): SettingValue | undefined;
  /** Записати перевизначення; рядок — причина відмови (сесія йде). */
  writeOverride(write: SessionOverrideWrite): string | null;
  pause(module: string, source: ModuleSource): Promise<void>;
  resume(module: string, source: ModuleSource): Promise<void>;
}
