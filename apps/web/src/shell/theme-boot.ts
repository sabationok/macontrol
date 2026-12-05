/**
 * Вигляд клієнта (тема, шпалера, акцент): спільне для серверного layout (скрипт у <head>) і секції «Вигляд».
 * Без 'use client'. Сам механізм у лібі Umbra; тут лише налаштування MaControl. Усе лише в цьому браузері.
 */
import { UNSPLASH_WALLPAPERS, appearanceBootScript, type AppearanceConfig } from '@sabationok/umbra-ui/appearance-boot';

/** Стиль цифр таймера: 'off' | 'roll' | 'flip' (timer-prefs.ts). Ставиться як data-timer-motion на <html>; 'off' гасить анімації. */
export const TIMER_MOTION_KEY = 'macontrol:timer-motion';

/** Ключі `macontrol:theme`, `macontrol:wallpaper`, `macontrol:wallpaper-photo`, `macontrol:accent` — як і були. */
export const APPEARANCE: AppearanceConfig = {
  prefix: 'macontrol',
  defaultTheme: 'dark',
  defaultWallpaper: 'sea',
  wallpapers: UNSPLASH_WALLPAPERS,
  dataset: { timerMotion: TIMER_MOTION_KEY },
};

/** Виконується в <head> до гідрації, щоб не блимало; `?theme=` і `?backdrop=off` перекривають збережене. */
export const THEME_BOOT_SCRIPT = appearanceBootScript(APPEARANCE);
