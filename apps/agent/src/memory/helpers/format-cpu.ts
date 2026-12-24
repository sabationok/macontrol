/** Процесор програми для підпису: % одного ядра, ціле число (може бути більше 100); немає цифри — `null`, прочерка не малюємо. */
export function formatCpu(cpu: number | null | undefined): string | null {
  return typeof cpu === 'number' && Number.isFinite(cpu) ? `${Math.round(cpu)}%` : null;
}
