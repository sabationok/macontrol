import { useSyncExternalStore } from 'react';
import { TELEGRAM_READY_EVENT } from './host-boot';
import type { TelegramWebApp } from './telegram-web-app.types';

export type HostType = 'telegram' | 'browser';

/**
 * Де відкрито Web UI. Єдиний сигнал — міст Telegram з непорожнім `initData`; на сервері — `browser`.
 * Лише цей модуль читає `window.Telegram`.
 */
export function detectHost(): HostType {
  if (typeof window === 'undefined') return 'browser';
  return window.Telegram?.WebApp?.initData ? 'telegram' : 'browser';
}

function bridge(): TelegramWebApp | null {
  return detectHost() === 'telegram' ? (window.Telegram?.WebApp ?? null) : null;
}

function subscribe(onChange: () => void) {
  window.addEventListener(TELEGRAM_READY_EVENT, onChange);
  return () => window.removeEventListener(TELEGRAM_READY_EVENT, onChange);
}

export function useHostType(): HostType {
  return useSyncExternalStore(subscribe, detectHost, () => 'browser');
}

export const useEmbedded = () => useHostType() !== 'browser';

/** Підписаний Telegram `initData` для входу (`/api/auth/telegram`); поза Telegram — null. */
export const telegramInitData = (): string | null => bridge()?.initData ?? null;

/** Перший екран намальовано: Telegram прибирає заставку; на весь екран. Раз на завантаження сторінки. */
export function hostReady() {
  const app = bridge();
  if (typeof app?.ready === 'function') app.ready();
  if (typeof app?.expand === 'function') app.expand();
}

/** Тема Telegram (`light` | `dark`) і підписка на її зміну; поза Telegram — null і нічого. */
export function hostColorScheme(): 'light' | 'dark' | null {
  return bridge()?.colorScheme ?? null;
}

export function onHostThemeChanged(handler: () => void): () => void {
  const app = bridge();
  if (typeof app?.onEvent !== 'function') return () => undefined;
  app.onEvent('themeChanged', handler);
  return () => app.offEvent?.('themeChanged', handler);
}

/** Легкий відгук на дотик; поза Telegram чи без підтримки — нічого (косметика, не помилка). */
export function hostHaptic() {
  try {
    bridge()?.HapticFeedback?.impactOccurred?.('light');
  } catch {
    // косметика
  }
}
