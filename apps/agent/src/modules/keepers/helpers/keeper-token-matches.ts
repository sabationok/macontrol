import { timingSafeEqual } from 'node:crypto';

/** Токен запиту з заголовка збігається зі збереженим (порівняння за сталий час). */
export function keeperTokenMatches(stored: string, given: string | undefined): boolean {
  if (!given) return false;
  const a = Buffer.from(stored);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}
