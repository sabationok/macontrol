/** Шифрований канал Web UI ↔ сервер (docs/lan-channel-spec.md). */
export const CHANNEL_HELLO_PATH = '/api/channel/hello';
/** Усі виклики API в каналі: один шлях, справжні метод і шлях — усередині кадру. */
export const CHANNEL_PATH = '/api/channel';
export const CHANNEL_HEADER = 'x-mc-channel';
/** Токен вебсесії всередині кадру (на LAN кук немає). */
export const SESSION_HEADER = 'x-mc-session';
export const CHANNEL_ERROR_CODES = {
  /** Звичайний `/api/*` не з цього Mac і не через Tailscale. */
  required: 'CHANNEL_REQUIRED',
  /** Сервер не знає каналу (рестарт, строк минув): новий `hello`. */
  unknown: 'CHANNEL_UNKNOWN',
  /** Кадр не розшифрувався або повтор. */
  badFrame: 'CHANNEL_BAD_FRAME',
} as const;
