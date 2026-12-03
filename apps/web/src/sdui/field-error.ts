/** Перевірка поля перед записом: та сама для рядка-поля і числового поля форми. */
export function fieldError(kind: string, text: string, min?: number, max?: number): string | null {
  if (kind !== 'number') return null;
  if (!text.trim()) return 'Введи число';
  const n = Number(text);
  if (!Number.isFinite(n)) return 'Лише число';
  if (min !== undefined && n < min) return `Не менше ${min}`;
  if (max !== undefined && n > max) return `Не більше ${max}`;
  return null;
}
