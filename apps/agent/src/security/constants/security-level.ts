import type { SecurityLevelDef } from '../types/security-level.types';

/** Ключ у settings модуля `security`: `security.level`. */
export const SECURITY_LEVEL_KEY = 'level';

/** Рівні безпеки; єдине місце, де лежать числа (довжина пароля). */
export const SECURITY_LEVELS: SecurityLevelDef[] = [
  { value: 'low', label: 'Низький', hint: 'Пароль Web UI від 4 символів.', passwordMinLength: 4 },
  { value: 'normal', label: 'Звичайний', hint: 'Пароль Web UI від 8 символів.', passwordMinLength: 8 },
  { value: 'high', label: 'Високий', hint: 'Пароль Web UI від 12 символів.', passwordMinLength: 12 },
];
