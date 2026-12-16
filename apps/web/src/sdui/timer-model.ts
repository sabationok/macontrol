'use client';
import { clockSkewNote, isShown, readStatePath, sessionPlanEnd } from '@macontrol/contracts';
import type { AppState, SessionPlan, UiTimer, UiTimerSource, UiTone } from '@macontrol/contracts';
import { useEffect, useState } from 'react';
import { useServerOffset, useStateSelector } from './app-state-store';
import { useSessionDraftValue } from './session-draft';

/**
 * Що малює таймер: готовий текст, підпис, тон або частка часу. Рахує `useTimerModel`; `TimerView` лише малює
 * (правило `frontend`: візуальна частина тупа, контейнер над нею).
 */
export interface TimerModel {
  text: string;
  caption?: string;
  tone?: UiTone;
  /** Частка часу, що лишилась (відлік із `from`): колір і смужка. */
  fraction: number | null;
  /** Секунда йде: відлік живий, звук-забавка має сенс. */
  ticking: boolean;
  /** Анімація цифр: лише поки вкладка видима і вікно у фокусі. Без фокусу цифри просто змінюються раз на секунду. */
  motion: boolean;
  /** Тихий рядок унизу, коли годинник пристрою відходить від сервера (`clockSkewNote`). */
  note?: string;
}

/** Вкладка видима і вікно у фокусі. */
function useFocused(): { visible: boolean; focused: boolean } {
  const read = () => ({
    visible: typeof document === 'undefined' || !document.hidden,
    focused: typeof document === 'undefined' || document.hasFocus(),
  });
  const [state, setState] = useState(read);
  useEffect(() => {
    const update = () => setState(read());
    window.addEventListener('focus', update);
    window.addEventListener('blur', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.removeEventListener('focus', update);
      window.removeEventListener('blur', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return state;
}

/**
 * Годинник сервера раз на `ms`: `Date.now()` цього пристрою плюс зсув від сервера, тож відлік збігається з
 * сервером, навіть коли годинник пристрою відстає. Стоїть, поки `active` не true (вкладка схована — не тікає зовсім).
 */
function useClock(active: boolean, ms: number, offset: number): number {
  const [local, setLocal] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setLocal(Date.now());
    const timer = setInterval(() => setLocal(Date.now()), ms);
    return () => clearInterval(timer);
  }, [active, ms]);
  return local + offset;
}

/** «H:MM:SS» для кількості секунд. */
export function clockSpan(s: number): string {
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** «HH:MM» за годинником цього пристрою. */
export function clockOf(time: string | number): string {
  return new Date(time).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
}

/** Перше джерело, чия умова збігається зі стейтом (без умови — завжди). */
export function pickTimerSource(state: AppState | undefined, sources: UiTimerSource[]): UiTimerSource | undefined {
  return sources.find((source) => !source.when || (state !== undefined && isShown(state, source.when)));
}

/** Сирі значення стейту, потрібні джерелу (примітиви або гілки як є — селектор не створює нових обʼєктів). */
interface SourceInputs {
  until?: unknown;
  from?: unknown;
  remaining?: unknown;
  plan?: unknown;
}

/** Чиста функція: джерело + значення стейту + вибір у чернетці + час → що малювати. */
export function timerFromSource(source: UiTimerSource, inputs: SourceInputs, draftValue: unknown, now: number): Omit<TimerModel, 'motion'> {
  const variant = source.variant;
  switch (variant.kind) {
    case 'countdown': {
      const until = typeof inputs.until === 'string' ? new Date(inputs.until).getTime() : NaN;
      const left = Math.floor((until - now) / 1000);
      if (!Number.isFinite(left) || left <= 0) return { text: variant.value, tone: source.tone, fraction: null, ticking: false };
      const from = typeof inputs.from === 'string' ? new Date(inputs.from).getTime() : NaN;
      const fraction = Number.isFinite(from) ? Math.min(1, Math.max(0, (until - now) / (until - from || 1))) : null;
      return {
        text: clockSpan(left),
        caption: variant.caption ? `${variant.caption} ${clockOf(until)}` : undefined,
        tone: source.tone,
        fraction,
        ticking: true,
      };
    }
    case 'paused': {
      const seconds = typeof inputs.remaining === 'number' ? Math.max(0, Math.floor(inputs.remaining)) : 0;
      return { text: clockSpan(seconds), caption: variant.caption, tone: source.tone, fraction: null, ticking: false };
    }
    case 'plan': {
      const server = inputs.plan as SessionPlan | null | undefined;
      // Тривалість, вибрана у формі старту до «Старт», важливіша за план сервера; час (`clock`) — лише з сервера.
      // Власна тривалість («Свій…») не в мапі варіантів: її значення — хвилини.
  const draftSeconds = draftValue !== undefined && variant.seconds
    ? variant.seconds[String(draftValue)] ?? (Number(draftValue) > 0 ? Number(draftValue) * 60 : undefined)
    : undefined;
      const plan: SessionPlan | null | undefined = draftSeconds !== undefined && (!server || 'seconds' in server) ? { seconds: draftSeconds } : server;
      if (!plan) return { text: '—', tone: source.tone, fraction: null, ticking: false };
      const end = sessionPlanEnd(plan, now);
      const seconds = Math.max(60, Math.round((end - now) / 60_000) * 60);
      return { text: clockSpan(seconds), caption: `${variant.caption} ${clockOf(end)}`, tone: source.tone, fraction: null, ticking: false };
    }
    case 'fixed':
      return { text: variant.value, caption: variant.caption, tone: source.tone, fraction: null, ticking: false };
  }
}

/** Старий вузол без `sources` (layout старшої версії сервера): поля `until` / `remainingSeconds` / `plan`. */
function legacyTimer(node: UiTimer, now: number): Omit<TimerModel, 'motion'> {
  if (node.until) {
    const source: UiTimerSource = { tone: node.tone, variant: { kind: 'countdown', until: '', caption: node.untilCaption, value: node.value } };
    const model = timerFromSource(source, { until: node.until, from: node.from }, undefined, now);
    return model.ticking ? model : { ...model, caption: node.caption };
  }
  if (node.remainingSeconds != null) return timerFromSource({ tone: node.tone, variant: { kind: 'paused', remaining: '', caption: node.caption } }, { remaining: node.remainingSeconds }, undefined, now);
  if (node.plan) return timerFromSource({ tone: node.tone, variant: { kind: 'plan', plan: '', caption: node.planCaption ?? '' } }, { plan: node.plan }, undefined, now);
  return { text: node.value, caption: node.caption, tone: node.tone, fraction: null, ticking: false };
}

const pathsOf = (source: UiTimerSource | undefined) => {
  const v = source?.variant;
  if (!v) return {};
  if (v.kind === 'countdown') return { until: v.until, from: v.from };
  if (v.kind === 'paused') return { remaining: v.remaining };
  if (v.kind === 'plan') return { plan: v.plan };
  return {};
};

/**
 * Контейнер таймера: бере джерело за стейтом, значення його шляхів, вибір тривалості з чернетки форми старту і
 * годинник. Секунда тікає лише поки вкладка видима; без фокусу вікна — без анімації цифр.
 */
export function useTimerModel(node: UiTimer): TimerModel {
  const sources = node.sources;
  const index = useStateSelector((state) => (sources ? sources.indexOf(pickTimerSource(state, sources) as UiTimerSource) : -1));
  const source = sources && index >= 0 ? sources[index] : undefined;
  const paths = pathsOf(source);
  const until = useStateSelector((state) => (paths.until ? readStatePath(state, paths.until) : undefined));
  const from = useStateSelector((state) => (paths.from ? readStatePath(state, paths.from) : undefined));
  const remaining = useStateSelector((state) => (paths.remaining ? readStatePath(state, paths.remaining) : undefined));
  const plan = useStateSelector((state) => (paths.plan ? readStatePath(state, paths.plan) : undefined));
  const draftValue = useSessionDraftValue(source?.variant.kind === 'plan' ? source.variant.draft : undefined);
  const { visible, focused } = useFocused();
  const kind = source?.variant.kind;
  // Відлік тікає щосекунди; план («до HH:MM») — раз на 15 с, бо міняється лише хвилина.
  const live = sources ? kind === 'countdown' || kind === 'plan' : Boolean(node.until) || Boolean(node.plan);
  const countdown = sources ? kind === 'countdown' : Boolean(node.until);
  const offset = useServerOffset();
  const now = useClock(visible && live, countdown ? 1000 : 15_000, offset ?? 0);
  const model = sources
    ? source
      ? timerFromSource(source, { until, from, remaining, plan }, draftValue, now)
      : { text: node.value, caption: node.caption, tone: node.tone, fraction: null, ticking: false }
    : legacyTimer(node, now);
  const note = live ? (clockSkewNote(offset) ?? undefined) : undefined;
  return { ...model, motion: visible && focused, note };
}
