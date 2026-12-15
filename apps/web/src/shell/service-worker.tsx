'use client';

import { useEffect } from 'react';

const SW_CACHES = ['macontrol-static-v1', 'macontrol-pages-v1'];

/**
 * Реєструє `/sw.js` (встановлюваний PWA на Android). Лише в безпечному контексті: https (Vercel, tailnet `*.ts.net`)
 * і localhost. На `http://192.168.x.x` браузер service worker не дасть, тож там лише ярлик на головному екрані.
 * Лише в production-збірці: `next dev` не хешує імена чанків, а `sw.js` кешує `/_next/static/` без перевірки,
 * тож після оновлення залежностей dev / preview показував би старий код вічно. У dev навпаки знімаємо
 * реєстрацію і чистимо кеші, щоб уже «отруєні» браузери вилікувались при наступному завантаженні.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV !== 'production') {
      navigator.serviceWorker
        .getRegistrations()
        .then((list) => Promise.all(list.map((r) => r.unregister())))
        .then(() => ('caches' in window ? Promise.all(SW_CACHES.map((name) => caches.delete(name))) : undefined))
        .catch(() => undefined);
      return;
    }
    if (!window.isSecureContext) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
  }, []);
  return null;
}
