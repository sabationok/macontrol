

/** Так сервер підписує свій токен у списку токенів на сторінці «Сховище». */
export const WEB_STORE_CLIENT_NAME = 'Сервер MaControl';

export const WEB_STORE_TIMEOUT_MS = 10_000;

/** Довжина пароля, який сервер генерує сам (base64url з 24 випадкових байтів). */
export const WEB_STORE_PASSWORD_BYTES = 24;

export const WEB_STORE_MIN_PASSWORD = 12;

/** Паузи перед автоповтором підключення (spec `docs/web-connect-spec.md`, 4в): п'ять спроб, далі стоп. */
export const WEB_STORE_RETRY_STEPS_MS: readonly number[] = [5_000, 15_000, 45_000, 120_000, 300_000];

/** Сайт пускає після `TOO_MANY_ATTEMPTS` за чверть години: одна спроба через цей час. */
export const WEB_STORE_RATE_LIMIT_RETRY_MS = 15 * 60_000;
