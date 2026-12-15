/**
 * Id сторінки сервера — крапковий шлях за контекстом: `<модуль>.<сторінка>[.<підсторінка>]`, а сторінка, що є єдиною чи
 * головною в модулі, — просто `<модуль>`. Сегмент — слово малими літерами, цифрами й дефісом (`web-ui`, `debug.events`).
 * Шлях у URL веба — той самий id, де `.` → `/` (`web-ui.devices` → `/app/web-ui/devices`).
 */
export const PAGE_ID_PATTERN = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$/;

/** Чи id сторінки відповідає шаблону. */
export function isPageId(value: string): boolean {
  return PAGE_ID_PATTERN.test(value);
}

/** Єдиний спосіб скласти id сторінки: `pageId('debug', 'events')` → `debug.events`; `pageId('proximity')` → `proximity`. */
export function pageId(module: string, ...segments: string[]): string {
  const id = [module, ...segments].join('.');
  if (!isPageId(id)) throw new Error(`Page id "${id}" is outside the pattern ${PAGE_ID_PATTERN.source}`);
  return id;
}
