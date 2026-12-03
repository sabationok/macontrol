/** Відповідь сайту з кодом стору (`StoreErrorCode`) або мережева помилка (`code` = null). */
export class WebStoreError extends Error {
  readonly code: string | null;
  readonly status: number;
  constructor(code: string | null, status: number, message: string) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

/** Ці помилки сервер сам не виправить: потрібен пароль від власника або вільне місце на сайті. */
export const OWNER_CODES = new Set(['INVALID_PASSWORD', 'PREFIX_LIMIT', 'TOO_MANY_ATTEMPTS']);

const MESSAGES: Record<string, string> = {
  INVALID_PASSWORD: 'Пароль не підходить до префікса на сайті. Задай пароль цього префікса тут.',
  PREFIX_LIMIT: 'На сайті вже три префікси. Звільни місце на сторінці «Сховище».',
  TOO_MANY_ATTEMPTS: 'Забагато невдалих спроб; сайт пустить за чверть години.',
  STORE_UNAVAILABLE: 'Сховище на сайті не налаштоване.',
};

export const describeWebStoreError = (error: unknown): string =>
  error instanceof WebStoreError ? (error.code && MESSAGES[error.code]) || error.message : error instanceof Error ? error.message : String(error);
