/** Чи працює long polling бота і з якого часу (ISO); `since` — останній старт або зупинка. */
export interface TelegramRunState {
  running: boolean;
  username: string | null;
  since: string | null;
}
