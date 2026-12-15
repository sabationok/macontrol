/** Шифрований канал Web UI ↔ сервер (docs/lan-channel-spec.md). */
export const CHANNEL_HELLO_PATH = '/api/channel/hello';
/** Усі виклики API в каналі: один шлях, справжні метод і шлях — усередині кадру. */
export const CHANNEL_PATH = '/api/channel';
export const CHANNEL_HEADER = 'x-mc-channel';
/** Лише ці заголовки з кадру доходять до маршрутів сервера; заголовки ідентифікації, проксі та Host беруться лише із зовнішнього запиту. */
export const CHANNEL_INNER_HEADERS = ['accept', 'accept-language', 'if-none-match', 'last-event-id', 'x-macontrol-preview'] as const;
/**
 * Токен вебсесії всередині кадру: на LAN кук немає. Сервер перекладає його в куку `mc_session` запиту і назад —
 * `Set-Cookie` відповіді в цей заголовок кадру (порожній — сесію закрито).
 */
export const SESSION_HEADER = 'x-mc-session';
export const CHANNEL_ERROR_CODES = {
  /** Звичайний `/api/*` не з цього Mac і не через Tailscale. */
  required: 'CHANNEL_REQUIRED',
  /** Сервер не знає каналу (рестарт, строк минув): новий `hello`. */
  unknown: 'CHANNEL_UNKNOWN',
  /** Кадр не розшифрувався або повтор. */
  badFrame: 'CHANNEL_BAD_FRAME',
  /** Підпис `hello` не пройшов або пристрою вже немає: сполучити знову. */
  deviceUnknown: 'CHANNEL_DEVICE_UNKNOWN',
} as const;

/** GET і відповідний HEAD без кадру на LAN. Решта API потребує каналу. */
export const PLAIN_READ_ROUTES = ['/api/ui/shell', '/api/ui/pages/:pageId', '/api/ui/state', '/api/ui/live', '/api/auth/session'] as const;

export function isPlainRead(method: string, path: string): boolean {
  if (method !== 'GET' && method !== 'HEAD') return false;
  const [pathname] = path.split('?', 1);
  return PLAIN_READ_ROUTES.some((route) => {
    if (!route.endsWith('/:pageId')) return pathname === route;
    const prefix = route.slice(0, -':pageId'.length);
    if (!pathname.startsWith(prefix)) return false;
    const id = pathname.slice(prefix.length);
    return id !== '' && !/[/\\#]|%2f|%5c|^(?:\.|%2e){1,2}$/i.test(id);
  });
}
