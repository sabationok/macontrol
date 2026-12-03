// TODO(cleanup): прибрати разом з усією папкою `mocks/`, коли нові екрани прийдуть із сервера.

const KEY = 'macontrol.preview';
/** Та сама позначка в куці: middleware Vercel-збірки пускає прев'ю без входу лише на читання (GET). */
export const PREVIEW_COOKIE = 'mc_preview';

/**
 * Чи показувати мок-сторінки поверх живих. `?preview=1` / `?preview=0` в адресі вмикає / вимикає і запам'ятовує.
 * За замовчуванням вимкнене всюди: вмикає кнопка «Прев'ю» внизу сторінки входу, вимикає вхід паролем або вихід.
 */
export function isPreviewOn(): boolean {
  if (typeof window === 'undefined' || !isPreviewAvailable()) return false;
  const on = readPreview();
  writeCookie(on);
  return on;
}

function readPreview(): boolean {
  const fromUrl = new URLSearchParams(window.location.search).get('preview');
  if (fromUrl === '1' || fromUrl === '0') setPreview(fromUrl === '1');
  try {
    const saved = localStorage.getItem(KEY);
    if (saved !== null) return saved === '1';
  } catch {
    // Сховище недоступне (приватне вікно): лишається значення за замовчуванням.
  }
  return false;
}

/**
 * Прев'ю — наша фіча на всіх stage, крім проду (owner, 2026-12-03). Stage збірки — з `STAGE` на час білду
 * (`scripts/deploy-web.sh`). Закрито за замовчуванням: лише явний dev, порожній чи невідомий stage прев'ю не відкриває.
 */
const PREVIEW_STAGES = new Set(['dev']);
export function isPreviewAvailable(): boolean {
  return PREVIEW_STAGES.has(process.env.NEXT_PUBLIC_STAGE ?? '');
}

function writeCookie(on: boolean): void {
  document.cookie = on ? `${PREVIEW_COOKIE}=1; Path=/; Max-Age=2592000; SameSite=Lax` : `${PREVIEW_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export function setPreview(on: boolean): void {
  if (typeof document !== 'undefined') writeCookie(on);
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // Без сховища перемикач діє лише через `?preview=1` в адресі.
  }
}
