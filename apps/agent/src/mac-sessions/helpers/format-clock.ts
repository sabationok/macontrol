/** Час `HH:MM` (24 години) за місцевим годинником сервера. */
export function formatClock(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/**
 * Кінець сесії як `HH:MM` для поля «До»: сесія йде — її `endsAt`, на паузі — зараз плюс залишок, без сесії чи
 * безстрокова — null.
 */
export function sessionEndClock(
  session: { endsAt: string | null; remainingSeconds: number | null } | null,
  now: Date,
): string | null {
  if (!session) return null;
  if (session.endsAt) {
    const end = new Date(session.endsAt);
    return Number.isNaN(end.getTime()) ? null : formatClock(end);
  }
  if (session.remainingSeconds === null || session.remainingSeconds === undefined) return null;
  return formatClock(new Date(now.getTime() + session.remainingSeconds * 1000));
}
