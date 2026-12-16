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

/** Кінець сесії для поля «До»: `HH:MM`, день і хвилини до нього; без сесії — усе null. */
export interface SessionEndView {
  endAt: string | null;
  endDay: 'today' | 'tomorrow' | null;
  endIn: number | null;
}

export const NO_SESSION_END: SessionEndView = { endAt: null, endDay: null, endIn: null };

/**
 * Підпис дня під полем «До» (owner: підпис належить серверу, години — за годинником Mac): `endDay` — сьогодні чи
 * завтра за місцевою датою сервера, `endIn` — повних хвилин до кінця (округлено вгору, щонайменше 1). Рахується
 * для ПОТОЧНОГО кінця сесії; для ще не збереженого введеного значення веб рахує підпис сам, лише поки крутить колеса.
 */
export function sessionEndView(
  session: { endsAt: string | null; remainingSeconds: number | null } | null,
  now: Date,
): SessionEndView {
  const endAt = sessionEndClock(session, now);
  if (!session || endAt === null) return NO_SESSION_END;
  const end = session.endsAt ? new Date(session.endsAt) : new Date(now.getTime() + (session.remainingSeconds ?? 0) * 1000);
  const endDay = end.toDateString() === now.toDateString() ? 'today' : 'tomorrow';
  return { endAt, endDay, endIn: Math.max(1, Math.ceil((end.getTime() - now.getTime()) / 60_000)) };
}
