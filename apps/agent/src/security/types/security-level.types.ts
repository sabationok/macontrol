/** Рівень безпеки аппки: від нього залежить, наприклад, мінімальна довжина пароля Web UI. */
export type SecurityLevel = 'low' | 'normal' | 'high';

/** Один рівень: значення, підписи для вибору і правила, що від нього залежать. */
export interface SecurityLevelDef {
  value: SecurityLevel;
  label: string;
  hint: string;
  /** Мінімальна довжина пароля Web UI; діє лише тоді, коли пароль задають. */
  passwordMinLength: number;
}

/** Що сторінка «Безпека» показує про рівень: поточний і типовий для stage. */
export interface SecurityLevelView {
  value: SecurityLevel;
  defaultLabel: string;
}
