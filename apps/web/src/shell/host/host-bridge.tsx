'use client';

import { useEffect } from 'react';
import { getInstanceState } from '@/instance-state/instance-state';
import { hostColorScheme, hostHaptic, hostReady, onHostThemeChanged, useHostType } from './host';


/**
 * Web UI всередині Telegram Mini App: `ready()` + `expand()` один раз після першого екрана, тема з Telegram (коли
 * власник не обрав свою), легкий відгук на натискання кнопок. У звичайному браузері нічого не робить.
 */
export function HostBridge() {
  const host = useHostType();
  useEffect(() => {
    if (host !== 'telegram') return;
    hostReady();
    const applyTheme = () => {
      // Збережена тема клієнта (instance `theme`): якщо власник обрав світлу чи темну, Telegram її не перебиває.
      const saved = getInstanceState('theme');
      const scheme = hostColorScheme();
      if (scheme && (!saved || saved === 'system')) document.documentElement.dataset.theme = scheme;
    };
    applyTheme();
    const offTheme = onHostThemeChanged(applyTheme);
    const onClick = (event: MouseEvent) => {
      if ((event.target as Element | null)?.closest?.('button, [role="button"], a')) hostHaptic();
    };
    document.addEventListener('click', onClick, { capture: true, passive: true });
    return () => {
      offTheme();
      document.removeEventListener('click', onClick, { capture: true });
    };
  }, [host]);
  return null;
}
