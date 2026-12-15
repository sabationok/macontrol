/**
 * Вигляд клієнта (тема, шпалера, акцент): спільне для серверного layout (скрипт у <head>) і секції «Вигляд».
 * Без 'use client'. Сам механізм у лібі Umbra; тут лише налаштування MaControl. Усе лише в цьому браузері.
 */
import { UNSPLASH_WALLPAPERS, appearanceBootScript, type AppearanceConfig } from '@sabationok/umbra-ui/appearance-boot';
import { INSTANCE_MOVES, migrateLocalStorage } from '../instance-state/instance-migration';

/** Стиль цифр таймера: 'off' | 'roll' | 'flip' (timer-prefs.ts). Ставиться як data-timer-motion на <html>; 'off' гасить анімації. */
export const TIMER_MOTION_KEY = 'macontrol:timer-motion';

/**
 * Ключі Umbra живуть у просторі instance state: `macontrol:instance:theme` (той самий, що `theme` у instanceState),
 * `…:wallpaper`, `…:wallpaper-photo`, `…:accent`. Старі `macontrol:*` переносяться один раз (instance-migration).
 */
export const APPEARANCE: AppearanceConfig = {
  prefix: 'macontrol:instance',
  defaultTheme: 'dark',
  defaultWallpaper: 'sea',
  wallpapers: UNSPLASH_WALLPAPERS,
  dataset: { timerMotion: TIMER_MOTION_KEY },
};

/** Перенос старих ключів до застосування теми, щоб перший кадр не блимав. Та сама функція, що в instance-migration. */
const MIGRATE_SCRIPT = `(${migrateLocalStorage.toString()})(${JSON.stringify(INSTANCE_MOVES)});`;

/** Виконується в <head> до гідрації, щоб не блимало; `?theme=` і `?backdrop=off` перекривають збережене. */
export const THEME_BOOT_SCRIPT = MIGRATE_SCRIPT + appearanceBootScript(APPEARANCE);
