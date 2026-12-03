

/** Так сервер підписує свій токен у списку токенів на сторінці «Сховище». */
export const WEB_STORE_CLIENT_NAME = 'Сервер MaControl';

/** Мережа чи сайт недоступні — нова спроба за стільки. Пароль чи місце — ні: там чекаємо власника. */
export const WEB_STORE_RETRY_MS = 5 * 60_000;

export const WEB_STORE_TIMEOUT_MS = 10_000;

/** Довжина пароля, який сервер генерує сам (base64url з 24 випадкових байтів). */
export const WEB_STORE_PASSWORD_BYTES = 24;

export const WEB_STORE_MIN_PASSWORD = 12;
