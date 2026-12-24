/**
 * Id цієї вкладки для живого каналу (`GET /api/ui/live?client=<id>`) і `watch` / `unwatch` джерел даних: сервер
 * знає, кому слати `data.stale`. Стабільний на вкладку (sessionStorage), формат `[A-Za-z0-9_-]{8,64}`.
 */
const KEY = 'macontrol:client';
let cached: string | undefined;

export function tabClientId(): string {
  if (cached) return cached;
  try {
    const saved = sessionStorage.getItem(KEY);
    if (saved && /^[A-Za-z0-9_-]{8,64}$/.test(saved)) return (cached = saved);
  } catch {
    // sessionStorage недоступний: id живе, поки живе модуль.
  }
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const id = `w${Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('')}`.slice(0, 32);
  try {
    sessionStorage.setItem(KEY, id);
  } catch {
    // див. вище
  }
  return (cached = id);
}
