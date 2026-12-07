/** «до 45 хв», «до 2 год», «до 1 год 30 хв»; 0 / null — «без обмеження». */
export function keeperHoldLabel(minutes: number | null): string {
  if (!minutes) return 'без обмеження';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `до ${rest} хв`;
  return rest ? `до ${hours} год ${rest} хв` : `до ${hours} год`;
}
