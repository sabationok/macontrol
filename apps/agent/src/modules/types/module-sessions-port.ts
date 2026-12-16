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

/** Перевизначення налаштування сесії: модуль, ключ значення (`<key>@battery` — для акумулятора) і значення. */
export interface SessionOverrideWrite {
  module: string;
  key: string;
  value: SettingValue;
}

/** Сесії Awake та Sleeper, доступні через порт у режимі standalone. */
export const MODULE_SESSIONS = Symbol('MODULE_SESSIONS');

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
  extend(module: string, minutes: number, source: ModuleSource): Promise<void>;
  setEndAt(module: string, hhmm: string, source: ModuleSource): Promise<void>;
}
