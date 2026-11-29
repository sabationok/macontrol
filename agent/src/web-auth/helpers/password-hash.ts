import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const PREFIX = 'scrypt';
const PARAMS = { N: 16384, r: 8, p: 1 } as const;
const KEY_LENGTH = 32;

/** Хеш пароля для `secrets.env`: `scrypt$N$r$p$<сіль>$<хеш>` (base64url). Сам пароль на диск не потрапляє. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, KEY_LENGTH, PARAMS);
  return [PREFIX, PARAMS.N, PARAMS.r, PARAMS.p, salt.toString('base64url'), hash.toString('base64url')].join('$');
}

export function isPasswordHash(value: string): boolean {
  return value.startsWith(`${PREFIX}$`) && value.split('$').length === 6;
}

/**
 * Збіг пароля зі збереженим значенням. Хеш — порівняння за його сіллю й параметрами. Відкритий текст (пароль з env /
 * Envify) — через scrypt з одноразовою сіллю, щоб час не залежав від довжини і збігу префікса.
 */
export function verifyPassword(stored: string, given: string): boolean {
  if (!isPasswordHash(stored)) {
    const salt = randomBytes(16);
    return timingSafeEqual(scryptSync(given, salt, KEY_LENGTH, PARAMS), scryptSync(stored, salt, KEY_LENGTH, PARAMS));
  }
  const [, n, r, p, salt, hash] = stored.split('$');
  const expected = Buffer.from(hash, 'base64url');
  const actual = scryptSync(given, Buffer.from(salt, 'base64url'), expected.length, { N: Number(n), r: Number(r), p: Number(p) });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
