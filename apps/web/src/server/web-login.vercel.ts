// TODO(cleanup): тимчасовий вхід Vercel-збірки, поки в неї немає ключа до Envify і справжньої авторизації (Nest auth).
import 'server-only';

/**
 * Вхід у Web UI на Vercel без бази: пароль — `DASHBOARD_PASSWORD` з env проєкту (як в Envify), сесія — підписана
 * кука з часом закінчення. Ключ підпису виводиться з пароля, тож зміна пароля гасить усі сесії. Web Crypto, бо
 * перевіряє і middleware (edge), і route handlers.
 */
export const SESSION_COOKIE = 'mc_session';
export const SESSION_HOURS = 12;
// Dev-фаза: власник задав простий пароль (2026-12-03), у Vercel його не менше 8 символів.
const MIN_PASSWORD = 8;
const encoder = new TextEncoder();

function password(): string | null {
  const value = process.env.DASHBOARD_PASSWORD;
  return value && value.length >= MIN_PASSWORD ? value : null;
}

export const isPasswordSet = () => password() !== null;

async function sign(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(message)));
  return btoa(String.fromCharCode(...mac)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Порівняння без раннього виходу: однакова довжина після HMAC, час не залежить від того, де розбіжність. */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function checkPassword(candidate: string): Promise<boolean> {
  const expected = password();
  if (!expected) return false;
  // Порівнюємо HMAC обох рядків, а не самі рядки: довжина пароля не видна з часу відповіді.
  return sameText(await sign('macontrol-web-login', candidate), await sign('macontrol-web-login', expected));
}

const message = (exp: number) => `macontrol-web-session:${exp}`;

/** Значення куки: `<exp>.<підпис>`, exp — unix-секунди. */
export async function issueSession(now = Date.now()): Promise<string> {
  const secret = password();
  if (!secret) throw new Error('DASHBOARD_PASSWORD не задано');
  const exp = Math.floor(now / 1000) + SESSION_HOURS * 3600;
  return `${exp}.${await sign(secret, message(exp))}`;
}

export async function isSessionValid(value: string | undefined, now = Date.now()): Promise<boolean> {
  const secret = password();
  if (!secret || !value) return false;
  const [expText, mac] = value.split('.');
  const exp = Number(expText);
  if (!Number.isInteger(exp) || !mac || exp * 1000 <= now) return false;
  return sameText(mac, await sign(secret, message(exp)));
}
