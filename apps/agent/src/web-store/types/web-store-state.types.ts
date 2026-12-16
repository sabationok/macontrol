/** Стан підключення сервера до сховища Web UI на Vercel; його показує розділ «Web UI» на Mac. */
export type WebStoreStatus = 'off' | 'connecting' | 'connected' | 'retrying';

export interface WebStoreState {
  status: WebStoreStatus;
  /** Адреса сайту для цього stage; null — сховища для stage немає. */
  site: string | null;
  prefix: string;
  /** Одна зрозуміла причина, чому не підключено. */
  error: string | null;
  /** Помилку виправляє лише власник (пароль, місце) — сервер не повторює сам. */
  needsOwner: boolean;
  /** Автоповтор (`status: 'retrying'`): номер спроби, скільки їх усього, час наступної (ISO). */
  retry: { attempt: number; of: number; at: string } | null;
}
