/** Тема клієнта: спільне для серверного layout (скрипт у <head>) і клієнтської секції «Вигляд». Без 'use client'. */
export type ThemeChoice = 'system' | 'light' | 'dark';

export const THEME_KEY = 'macontrol:theme';
export const DEFAULT_THEME: ThemeChoice = 'dark';
/** Стиль цифр таймера: 'off' | 'roll' | 'flip' (timer-prefs.ts). Ставиться як data-timer-motion на <html>; 'off' гасить анімації. */
export const TIMER_MOTION_KEY = 'macontrol:timer-motion';
export const THEME_COLOR = { dark: '#060403', light: '#f4f3f6' } as const;

/**
 * Шпалера під вікном: id готової, 'none', 'url:<https…>' (своє посилання) або 'own' (своє фото, data URL окремим ключем).
 * Усе лише в цьому браузері: вигляд одного пристрою, сервер про нього не знає.
 */
export const WALLPAPER_KEY = 'macontrol:wallpaper';
export const WALLPAPER_PHOTO_KEY = 'macontrol:wallpaper-photo';
export const ACCENT_KEY = 'macontrol:accent';
export const DEFAULT_WALLPAPER = 'sea';

/** Готові шпалери: фото з Unsplash (вільна ліцензія), вантажаться за посиланням, кешує браузер. */
const unsplash = (id: string, w: number) => `https://images.unsplash.com/photo-${id}?w=${w}&q=75&auto=format&fit=crop`;
const PRESET_PHOTOS = [
  { id: 'sea', label: 'Море', photo: '1507525428034-b723cf961d3e' },
  { id: 'ocean', label: 'Океан', photo: '1439405326854-014607f694d7' },
  { id: 'mountains', label: 'Гори', photo: '1506905925346-21bda4d32df4' },
  { id: 'sunset', label: 'Захід', photo: '1495616811223-4d98c6e9c869' },
];
export const WALLPAPERS = PRESET_PHOTOS.map((p) => ({ id: p.id, label: p.label, url: unsplash(p.photo, 2400), thumb: unsplash(p.photo, 320) }));
const WALLPAPER_URLS: Record<string, string> = Object.fromEntries(WALLPAPERS.map((w) => [w.id, w.url]));

/** Перший колір — акцент теми (без перекриття: світла тема лишає свій темніший помаранчевий). */
export const ACCENTS = ['#ff9b2f', '#3d8bff', '#7d6bff', '#3fcf8e', '#ff6b9a', '#ff5f5f'] as const;

/**
 * Ставить шпалеру й акцент на <html>. Одна функція і для скрипту до першого малювання (через toString), і для секції
 * «Вигляд», тож у ній лише параметри й вбудовані API: без імпортів, замикань і хелперів.
 */
export function applyAppearance(d: HTMLElement, wallpaper: string | null, photo: string | null, accent: string | null, presets: Record<string, string>) {
  var url: string | null = null;
  if (wallpaper === 'own') url = photo && photo.indexOf('data:image/') === 0 ? photo : null;
  else if (wallpaper && wallpaper.indexOf('url:https://') === 0) url = wallpaper.slice(4);
  else if (wallpaper) url = presets[wallpaper] || null;
  if (url) {
    d.dataset.backdrop = 'photo';
    d.style.setProperty('--wallpaper', 'url("' + url.replace(/["\\\n\r]/g, encodeURIComponent) + '")');
  } else {
    delete d.dataset.backdrop;
    d.style.removeProperty('--wallpaper');
  }
  var props = ['--accent', '--accent-2', '--accent-soft', '--accent-ink'];
  if (accent && /^#[0-9a-f]{6}$/i.test(accent)) {
    var n = parseInt(accent.slice(1), 16);
    var light = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.6;
    d.style.setProperty(props[0], accent);
    d.style.setProperty(props[1], 'color-mix(in srgb, ' + accent + ' 72%, white)');
    d.style.setProperty(props[2], 'color-mix(in srgb, ' + accent + ' 14%, transparent)');
    d.style.setProperty(props[3], light ? '#1a1206' : '#ffffff');
  } else {
    for (var i = 0; i < props.length; i++) d.style.removeProperty(props[i]);
  }
}

/** Той самий вибір, що й applyTheme / applyAppearance, але рядком: виконується в <head> до гідрації, щоб не блимало. */
export const THEME_BOOT_SCRIPT = `try{var d=document.documentElement,q=new URLSearchParams(location.search),s=localStorage,t=q.get('theme')||s.getItem('${THEME_KEY}')||'${DEFAULT_THEME}';if(t==='system')t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';d.dataset.theme=t==='light'?'light':'dark';var m=s.getItem('${TIMER_MOTION_KEY}');if(m)d.dataset.timerMotion=m;var w=q.get('backdrop')==='off'?'none':s.getItem('${WALLPAPER_KEY}')||'${DEFAULT_WALLPAPER}';(${applyAppearance.toString()})(d,w,w==='own'?s.getItem('${WALLPAPER_PHOTO_KEY}'):null,s.getItem('${ACCENT_KEY}'),${JSON.stringify(WALLPAPER_URLS)});addEventListener('DOMContentLoaded',function(){var m=document.querySelector('meta[name=theme-color]');m&&m.setAttribute('content',d.dataset.theme==='light'?'${THEME_COLOR.light}':'${THEME_COLOR.dark}')})}catch(e){}`;

/** Для секції «Вигляд»: застосувати вибір одразу. */
export function applyAppearanceNow(wallpaper: string, photo: string | null, accent: string | null) {
  applyAppearance(document.documentElement, wallpaper, photo, accent, WALLPAPER_URLS);
}
