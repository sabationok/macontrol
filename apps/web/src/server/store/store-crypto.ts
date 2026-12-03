import { createHash, createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';

/**
 * Криптографія міні-стору: пароль префікса (scrypt із сіллю), PKCE S256, хеш токенів і кодів, підпис куки керування.
 * Чиста логіка (без `server-only`), щоб її перевіряв `node --test`. Лише Node runtime, не edge.
 */

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 32 } as const;

const b64url = (buf: Buffer) => buf.toString('base64url');

function scrypt(password: string, salt: Buffer, N: number, r: number, p: number, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(password, salt, keylen, { N, r, p, maxmem: 64 * 1024 * 1024 }, (error, key) => (error ? reject(error) : resolve(key))),
  );
}

/** `scrypt$N$r$p$<сіль>$<хеш>`: параметри в рядку, щоб їх можна було підняти без міграції. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const { N, r, p, keylen } = SCRYPT;
  const key = await scrypt(password, salt, N, r, p, keylen);
  return ['scrypt', N, r, p, b64url(salt), b64url(key)].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [kind, N, r, p, salt, hash] = stored.split('$');
  if (kind !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64url');
  const key = await scrypt(password, Buffer.from(salt, 'base64url'), Number(N), Number(r), Number(p), expected.length);
  return key.length === expected.length && timingSafeEqual(key, expected);
}

export const sha256 = (value: string) => b64url(createHash('sha256').update(value).digest());

export const randomToken = (bytes = 32) => b64url(randomBytes(bytes));

/** RFC 7636 S256: `BASE64URL(SHA256(verifier)) === challenge`. Verifier — 43–128 символів з набору RFC. */
export function pkceMatches(verifier: string, challenge: string): boolean {
  if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) return false;
  const actual = Buffer.from(sha256(verifier));
  const wanted = Buffer.from(challenge);
  return actual.length === wanted.length && timingSafeEqual(actual, wanted);
}

/**
 * Переадресація лише на цей самий комп'ютер (RFC 8252 §7.3): `http://127.0.0.1|[::1]|localhost:<порт>/<шлях>`,
 * без логіна в URL і без фрагмента. Інакше чужий сайт отримав би код.
 */
export function isLoopbackRedirect(uri: string): boolean {
  let url: URL;
  try {
    url = new URL(uri);
  } catch {
    return false;
  }
  return url.protocol === 'http:' && ['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname) && !url.username && !url.password && !url.hash;
}

/** Кука керування префіксом: `<exp>.<hmac>`; ключ — хеш пароля, тож зміна пароля гасить усі такі куки. */
export function signAdmin(prefix: string, passwordHash: string, exp: number): string {
  return `${exp}.${b64url(createHmac('sha256', passwordHash).update(`store-admin:${prefix}:${exp}`).digest())}`;
}

export function isAdminValid(value: string | undefined, prefix: string, passwordHash: string, now = Date.now()): boolean {
  if (!value) return false;
  const [expText] = value.split('.');
  const exp = Number(expText);
  if (!Number.isInteger(exp) || exp * 1000 <= now) return false;
  const expected = Buffer.from(signAdmin(prefix, passwordHash, exp));
  const actual = Buffer.from(value);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Порівняння секретів без витоку через час: хеші однакової довжини. */
export function sameSecret(actual: unknown, wanted: string): boolean {
  if (typeof actual !== 'string' || actual.length === 0) return false;
  return timingSafeEqual(createHash('sha256').update(actual).digest(), createHash('sha256').update(wanted).digest());
}
