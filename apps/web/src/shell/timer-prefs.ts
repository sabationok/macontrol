'use client';

import { useSyncExternalStore } from 'react';
import { TIMER_MOTION_KEY } from './theme-boot';

/**
 * Секція «Таймер» на «Налаштуваннях»: налаштування лише цього клієнта, як тема; сервер про них не знає.
 * Стиль цифр: 'off' — просто, 'roll' — вкочуються, 'flip' — картки. Звук — забавка: навів або клікнув по таймеру,
 * і він тікає `seconds` секунд, потім сам замовкає.
 */
export type TimerStyle = 'off' | 'roll' | 'flip';
export type TimerSoundKind = 'off' | 'tick' | 'clack' | 'soft';

export interface TimerPrefs {
  style: TimerStyle;
  sound: TimerSoundKind;
  seconds: 30 | 60;
  volume: number;
}

const SOUND_KEY = 'macontrol:timer-sound';
const SECONDS_KEY = 'macontrol:timer-sound-seconds';
const VOLUME_KEY = 'macontrol:timer-sound-volume';
const DEFAULTS: TimerPrefs = { style: 'flip', sound: 'off', seconds: 30, volume: 0.45 };

function read(): TimerPrefs {
  try {
    const style = localStorage.getItem(TIMER_MOTION_KEY);
    const sound = localStorage.getItem(SOUND_KEY);
    const volume = Number(localStorage.getItem(VOLUME_KEY));
    return {
      style: style === 'off' || style === 'roll' || style === 'flip' ? style : DEFAULTS.style,
      sound: sound === 'tick' || sound === 'clack' || sound === 'soft' ? sound : DEFAULTS.sound,
      seconds: localStorage.getItem(SECONDS_KEY) === '60' ? 60 : 30,
      volume: localStorage.getItem(VOLUME_KEY) !== null && volume >= 0 && volume <= 1 ? volume : DEFAULTS.volume,
    };
  } catch {
    return DEFAULTS;
  }
}

let cache: TimerPrefs | null = null;
const listeners = new Set<() => void>();
const snapshot = () => (cache ??= read());
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTimerPrefs(): TimerPrefs {
  return useSyncExternalStore(subscribe, snapshot, () => DEFAULTS);
}

export function setTimerPrefs(patch: Partial<TimerPrefs>) {
  cache = { ...snapshot(), ...patch };
  try {
    localStorage.setItem(TIMER_MOTION_KEY, cache.style);
    localStorage.setItem(SOUND_KEY, cache.sound);
    localStorage.setItem(SECONDS_KEY, String(cache.seconds));
    localStorage.setItem(VOLUME_KEY, String(cache.volume));
  } catch {}
  document.documentElement.dataset.timerMotion = cache.style;
  listeners.forEach((listener) => listener());
}
