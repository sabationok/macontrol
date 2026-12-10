/**
 * До коли тримати дозволений запит: менше з того, що просила програма, і ліміту (правила, інакше налаштування).
 * Ліміт 0 / null і запит без строку — без обмеження (null).
 */
export function keeperHoldUntil(now: Date, askedMinutes: number | null, limitMinutes: number | null): string | null {
  const limit = limitMinutes && limitMinutes > 0 ? limitMinutes : null;
  const minutes = askedMinutes && limit ? Math.min(askedMinutes, limit) : (askedMinutes ?? limit);
  return minutes ? new Date(now.getTime() + minutes * 60_000).toISOString() : null;
}
