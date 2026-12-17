import type { UiTag } from '@macontrol/contracts';

/** Процесор програми для підпису: % одного ядра, ціле число (може бути більше 100); немає цифри — «—». */
export function formatCpu(cpu: number | null | undefined): string {
  return typeof cpu === 'number' && Number.isFinite(cpu) ? `${Math.round(cpu)}%` : '—';
}

/** Мітка процесора на картці програми поруч із розміром памʼяті. */
export function cpuTag(cpu: number | null | undefined): UiTag {
  return { label: formatCpu(cpu), tone: typeof cpu === 'number' ? 'accent' : 'gray' };
}
