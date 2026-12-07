/**
 * Конфіг Web UI свого stage (owner, 2026-12-07): спільний для всіх браузерів, що відкривають цей stage, зберігає його
 * Vercel-сервер у сховищі (`server/web-config.vercel.ts`, `/api/web-config`). Локальний Web UI на Mac його не має.
 * Без 'use client' і без server-only: типи й значення потрібні обом сторонам.
 */

/** Розмиття скла в px, повзунок (owner, 2026-12-07). */
export const GLASS_BLUR_MIN = 0;
export const GLASS_BLUR_MAX = 80;
export const GLASS_BLUR_STEP = 2;

/** 34px, як у лібі (`--wallpaper-filter`), тож без збереженого значення вигляд не змінюється. */
export const DEFAULT_GLASS_BLUR = 34;

export interface WebConfig {
  /** px */
  glassBlur: number;
}

export type WebConfigPatch = Partial<WebConfig>;

export const DEFAULT_WEB_CONFIG: WebConfig = { glassBlur: DEFAULT_GLASS_BLUR };

export function isGlassBlur(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= GLASS_BLUR_MIN && value <= GLASS_BLUR_MAX;
}

/** Значення токена ліби `--wallpaper-filter` для фото-підкладки. */
export function glassFilter(blurPx: number): string {
  return `blur(${blurPx}px) saturate(150%)`;
}

/** Остання відома з сервера ступінь розмиття: лише щоб не блимало до відповіді сервера, джерело — конфіг stage. */
export const GLASS_BLUR_CACHE_KEY = 'macontrol:glass-blur';

/** До гідрації: останнє відоме значення stage з кешу, щоб фон не блимав. Без кешу — розмиття ліби. */
export const GLASS_BLUR_BOOT_SCRIPT = `(function(){try{var b=Number(localStorage.getItem(${JSON.stringify(GLASS_BLUR_CACHE_KEY)}));var v=localStorage.getItem(${JSON.stringify(
  GLASS_BLUR_CACHE_KEY,
)});if(v!==null&&b>=${GLASS_BLUR_MIN}&&b<=${GLASS_BLUR_MAX})document.documentElement.style.setProperty('--wallpaper-filter','blur('+b+'px) saturate(150%)');}catch(e){}})();`;
