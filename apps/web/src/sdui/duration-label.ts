/** A custom duration in minutes: «2 год 35 хв», «3 год», «45 хв». */
export function durationLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? `${hours} год` : '', rest || !hours ? `${rest} хв` : ''].filter(Boolean).join(' ');
}
