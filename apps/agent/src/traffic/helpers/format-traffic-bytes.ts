import { GB, KB, MB } from '../constants/traffic';

/** «1,2 ГБ», «180 МБ», «640 КБ», «0 МБ»: як у звітах трафіку, з комою. */
export function formatTrafficBytes(bytes: number): string {
  if (bytes >= GB) return `${(bytes / GB).toFixed(1).replace('.', ',')} ГБ`;
  if (bytes >= MB || bytes === 0) return `${Math.round(bytes / MB)} МБ`;
  return `${Math.max(1, Math.round(bytes / KB))} КБ`;
}

/** Ліміт у МБ підписом: 1024 → «1 ГБ», 500 → «500 МБ». */
export function formatTrafficLimit(limitMb: number): string {
  return limitMb % 1024 === 0 ? `${limitMb / 1024} ГБ` : `${limitMb} МБ`;
}
