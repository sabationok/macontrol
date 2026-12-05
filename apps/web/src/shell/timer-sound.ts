'use client';

import type { TimerSoundKind } from '@/shell/timer-prefs';

/**
 * Звук таймера, згенерований Web Audio (без файлів і мережі). Порт артефакту «Звук таймера: тест».
 * Браузер дає грати лише після жесту (клік, тап, клавіша), тому перший жест на сторінці вмикає аудіо.
 * iPhone: Web Audio сам по собі «ambient» і німий при беззвучному перемикачі; тихий зациклений <audio>,
 * запущений у жесті, переводить сторінку в «playback».
 */
let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let keeper: HTMLAudioElement | null = null;
let armed = false;

/** 0,5 с тиші: WAV 8 кГц, 8 біт, моно, як data URI. */
function silentWav(): string {
  const n = 4000;
  const bytes = new Uint8Array(44 + n);
  const view = new DataView(bytes.buffer);
  const put = (offset: number, text: string) => Array.from(text).forEach((c, i) => (bytes[offset + i] = c.charCodeAt(0)));
  put(0, 'RIFF'); view.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, 8000, true); view.setUint32(28, 8000, true);
  view.setUint16(32, 1, true); view.setUint16(34, 8, true); put(36, 'data'); view.setUint32(40, n, true);
  bytes.fill(128, 44);
  let s = '';
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return `data:audio/wav;base64,${btoa(s)}`;
}

/** Викликати в жесті користувача. */
export function unlockTimerAudio() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    try {
      (navigator as unknown as { audioSession?: { type: string } }).audioSession!.type = 'playback';
    } catch {}
    ctx = new AC();
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (!keeper) {
    keeper = new Audio(silentWav());
    keeper.loop = true;
    keeper.setAttribute('playsinline', '');
  }
  if (keeper.paused) keeper.play().catch(() => {});
  const warm = ctx.createBufferSource();
  warm.buffer = ctx.createBuffer(1, 1, 22050);
  warm.connect(ctx.destination);
  warm.start(0);
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}

/** Перший жест будь-де на сторінці вмикає аудіо (Safari вірить лише click / touchend, Chrome ще pointerdown). */
export function armTimerAudio() {
  if (armed || typeof document === 'undefined') return;
  armed = true;
  const onGesture = () => {
    if (!ctx || ctx.state !== 'running') unlockTimerAudio();
  };
  for (const type of ['pointerdown', 'touchend', 'click', 'keydown']) document.addEventListener(type, onGesture, true);
}

function burst(t: number, volume: number, o: { freq: number; q: number; decay: number; gain: number; type?: BiquadFilterType }) {
  if (!ctx || !noise) return;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = o.type ?? 'bandpass';
  filter.frequency.value = o.freq;
  filter.Q.value = o.q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(o.gain * volume, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.decay);
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t);
  src.stop(t + o.decay + 0.02);
}

function tone(t: number, volume: number, o: { freq: number; decay: number; gain: number }) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = o.freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(o.gain * volume, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.decay);
  osc.connect(g).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + o.decay + 0.02);
}

/** Один удар; тиша, якщо аудіо ще не ввімкнене жестом. «Клац» — клапан відпустило, за .19 с він ліг (як анімація карток); глухо, без дзвону. */
export function playTimerSound(kind: TimerSoundKind, volume: number) {
  if (!ctx || ctx.state !== 'running' || kind === 'off') return;
  const t = ctx.currentTime + 0.005;
  if (kind === 'tick') {
    burst(t, volume, { freq: 3800, q: 6, decay: 0.028, gain: 0.9 });
    tone(t, volume, { freq: 1900, decay: 0.03, gain: 0.12 });
  } else if (kind === 'clack') {
    // Мʼякий: тихий шелест відпускання і глухий короткий стук картки, без різкого верху.
    burst(t, volume, { freq: 1500, q: 1.5, decay: 0.015, gain: 0.12 });
    burst(t + 0.19, volume, { freq: 700, q: 0.9, decay: 0.035, gain: 0.4, type: 'lowpass' });
    burst(t + 0.19, volume, { freq: 1100, q: 1.4, decay: 0.02, gain: 0.12 });
  } else {
    tone(t, volume, { freq: 880, decay: 0.09, gain: 0.22 });
    tone(t, volume, { freq: 1320, decay: 0.05, gain: 0.06 });
  }
}
