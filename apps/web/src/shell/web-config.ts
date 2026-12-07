/**
 * Конфіг Web UI свого stage (owner, 2026-12-07): спільний для всіх браузерів, що відкривають цей stage, зберігає його
 * Vercel-сервер у сховищі (`server/web-config.vercel.ts`, `/api/web-config`). Локальний Web UI на Mac його не має.
 * Без 'use client' і без server-only: типи й значення потрібні обом сторонам.
 */
export const GLASS_BLURS = ['none', 'soft', 'medium', 'strong'] as const;
export type GlassBlur = (typeof GLASS_BLURS)[number];

/** `medium` — 34px, як у лібі (`--wallpaper-filter`), тож без збереженого значення вигляд не змінюється. */
export const DEFAULT_GLASS_BLUR: GlassBlur = 'medium';

const GLASS_BLUR_PX: Record<GlassBlur, number> = { none: 0, soft: 16, medium: 34, strong: 64 };

export const GLASS_BLUR_LABELS: Record<GlassBlur, string> = { none: 'Без', soft: 'Слабке', medium: 'Середнє', strong: 'Сильне' };

export interface WebConfig {
  glassBlur: GlassBlur;
}

export type WebConfigPatch = Partial<WebConfig>;

export const DEFAULT_WEB_CONFIG: WebConfig = { glassBlur: DEFAULT_GLASS_BLUR };

export function isGlassBlur(value: unknown): value is GlassBlur {
  return typeof value === 'string' && (GLASS_BLURS as readonly string[]).includes(value);
}

/** Значення токена ліби `--wallpaper-filter` для фото-підкладки. */
export function glassFilter(blur: GlassBlur): string {
  return `blur(${GLASS_BLUR_PX[blur]}px) saturate(150%)`;
}

/** Остання відома з сервера ступінь розмиття: лише щоб не блимало до відповіді сервера, джерело — конфіг stage. */
export const GLASS_BLUR_CACHE_KEY = 'macontrol:glass-blur';

/** До гідрації: останнє відоме значення stage з кешу, щоб фон не блимав. Без кешу — розмиття ліби. */
export const GLASS_BLUR_BOOT_SCRIPT = `(function(){try{var b=localStorage.getItem(${JSON.stringify(GLASS_BLUR_CACHE_KEY)});var m=${JSON.stringify(
  Object.fromEntries(GLASS_BLURS.map((b) => [b, glassFilter(b)])),
)};if(m[b])document.documentElement.style.setProperty('--wallpaper-filter',m[b]);}catch(e){}})();`;
