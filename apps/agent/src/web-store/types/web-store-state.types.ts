/** Стан підключення сервера до сховища Web UI на Vercel; його показує розділ «Web UI» на Mac. */
export type WebStoreStatus = 'off' | 'connecting' | 'connected' | 'error';

export interface WebStoreState {
  status: WebStoreStatus;
  /** Адреса сайту для цього stage; null — сховища для stage немає. */
  site: string | null;
  prefix: string;
  /** Одна зрозуміла причина, чому не підключено. */
  error: string | null;
  /** Помилку виправляє лише власник (пароль, місце) — сервер не повторює сам. */
  needsOwner: boolean;
}
