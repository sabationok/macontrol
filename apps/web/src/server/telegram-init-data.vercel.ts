import 'server-only';
import { createPublicKey, verify } from 'node:crypto';

/**
 * Перевірка `initData` Telegram Mini App без токена бота (third-party validation, Ed25519): Telegram підписує
 * `<bot_id>:WebAppData\n<поля за абеткою>` своїм ключем, і сервер перевіряє підпис публічним ключем Telegram.
 * Токен бота на Vercel не потрібен. Id бота й id власника — не секрети, з env проєкту (`TELEGRAM_BOT_ID`,
 * `TELEGRAM_OWNER_ID`).
 */
// Публічний ключ Telegram для production-ботів (core.telegram.org/bots/webapps#validating-data-for-third-party-use).
const TELEGRAM_PUBLIC_KEY_HEX = 'e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d';
/** `initData` старіший за це не приймається: його могли перехопити й повторити. */
const MAX_AGE_SECONDS = 24 * 3600;
const MAX_INIT_DATA_LENGTH = 8192;

const publicKey = createPublicKey({
  key: { kty: 'OKP', crv: 'Ed25519', x: Buffer.from(TELEGRAM_PUBLIC_KEY_HEX, 'hex').toString('base64url') },
  format: 'jwk',
});

export type TelegramInitDataCheck = { ok: true; userId: string } | { ok: false; reason: 'NOT_CONFIGURED' | 'INVALID' | 'EXPIRED' | 'NOT_OWNER' };

const digits = (value: string | undefined) => (value && /^\d{1,20}$/.test(value) ? value : null);

export function checkTelegramInitData(initData: unknown, now = Date.now()): TelegramInitDataCheck {
  const botId = digits(process.env.TELEGRAM_BOT_ID);
  const ownerId = digits(process.env.TELEGRAM_OWNER_ID);
  if (!botId || !ownerId) return { ok: false, reason: 'NOT_CONFIGURED' };
  if (typeof initData !== 'string' || !initData || initData.length > MAX_INIT_DATA_LENGTH) return { ok: false, reason: 'INVALID' };
  const params = new URLSearchParams(initData);
  const signature = params.get('signature');
  if (!signature) return { ok: false, reason: 'INVALID' };
  const lines = [...params.entries()]
    .filter(([key]) => key !== 'hash' && key !== 'signature')
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`);
  const checkString = `${botId}:WebAppData\n${lines.join('\n')}`;
  let valid = false;
  try {
    valid = verify(null, Buffer.from(checkString), publicKey, Buffer.from(signature, 'base64url'));
  } catch {
    valid = false;
  }
  if (!valid) return { ok: false, reason: 'INVALID' };
  const authDate = Number(params.get('auth_date'));
  if (!Number.isInteger(authDate) || now / 1000 - authDate > MAX_AGE_SECONDS) return { ok: false, reason: 'EXPIRED' };
  let userId: string | null = null;
  try {
    const user = JSON.parse(params.get('user') ?? 'null') as { id?: unknown } | null;
    userId = typeof user?.id === 'number' || typeof user?.id === 'string' ? String(user.id) : null;
  } catch {
    userId = null;
  }
  if (userId !== ownerId) return { ok: false, reason: 'NOT_OWNER' };
  return { ok: true, userId };
}
