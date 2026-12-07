const GB = 1024 ** 3;

/** Байти в гігабайти: число з одним знаком після коми. */
export function toGb(bytes: number): number {
  return Math.round((bytes / GB) * 10) / 10;
}

/** «19,8 ГБ»; менше за 1 ГБ — «0,3 ГБ». */
export function formatGb(bytes: number): string {
  return `${toGb(bytes).toLocaleString('uk-UA', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ГБ`;
}

/** «19,8 з 24 ГБ». */
export function formatGbOf(bytes: number, total: number): string {
  return `${formatGb(bytes).replace(' ГБ', '')} з ${formatGb(total)}`;
}
