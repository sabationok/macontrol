'use client';
import type { UiEvent, UiPendingView } from '@macontrol/contracts';
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { errorText, useRuntime } from './runtime';

type ScopedSend = (event: UiEvent, label?: string) => Promise<void>;

const ScopeContext = createContext<ScopedSend | null>(null);

/** Зона помилок секції: її контроли шлють сюди, а відхилена дія з'являється в підписі секції. */
export const EventScope = ScopeContext.Provider;

/**
 * Відправка з найближчої зони. Секція показує помилку в підписі; поза секцією помилка йде в тост.
 * Помилку кидає далі, щоб форма, що її викликала, лишилась відкритою з текстом.
 */
export function useScopedSend(): ScopedSend {
  const scoped = useContext(ScopeContext);
  const { send, toast, notice } = useRuntime();
  const page = useCallback<ScopedSend>(
    async (event, label) => {
      try {
        await send(event, label);
      } catch (e) {
        const own = notice(e);
        if (own) toast(own.kind, own.title, own.detail);
        else toast('error', label ?? 'Не вдалося виконати дію', errorText(e));
        throw e;
      }
    },
    [send, toast, notice],
  );
  return scoped ?? page;
}

/** Зона секції: тримає останню помилку її дій. Нова дія її стирає. Батьківська зона помилку вже не бачить. */
export function useEventScope() {
  const { send, toast, notice } = useRuntime();
  const [error, setError] = useState<string | null>(null);
  const run = useCallback<ScopedSend>(
    async (event, label) => {
      setError(null);
      try {
        await send(event, label);
      } catch (e) {
        // Помилку з кодом показує її обробник тостом; у підпис секції — лише звичайні.
        const own = notice(e);
        if (own) toast(own.kind, own.title, own.detail);
        else setError(errorText(e));
        throw e;
      }
    },
    [send, toast, notice],
  );
  return { run, error };
}

/**
 * Де показати очікування дії (owner, 2026-12-09): рядок чи картка з `pending` дають його своїм контролам. `control` —
 * лоадер у самому контролі; `row` — рядок повідомляє, що дія летить, і сам малює лоадер на всій площі; `toast` —
 * тост-лоадер. У всіх випадках значення не міняється наперед, контрол вимкнений до відповіді.
 */
export interface PendingScope {
  view: UiPendingView;
  label: string;
  onBusy?: (busy: boolean) => void;
}

const PendingContext = createContext<PendingScope | null>(null);
export const PendingProvider = PendingContext.Provider;

/** Рядок з `pending: 'row'`: прапорець, поки хоч одна його дія летить. */
export function useRowPending(view: UiPendingView | undefined, label: string) {
  const [count, setCount] = useState(0);
  const onBusy = useCallback((busy: boolean) => setCount((n) => Math.max(0, n + (busy ? 1 : -1))), []);
  const scope = useMemo<PendingScope | null>(() => (view && view !== 'control' ? { view, label, onBusy } : null), [view, label, onBusy]);
  return { scope, busy: count > 0 };
}

/**
 * Прапорець «дія летить»: контрол блокується, кнопка стає лоадером, поки сервер не відповів і сторінка не перечиталась.
 * `send` не кидає: повертає текст помилки або null (зона вже показала її).
 */
export function useBusySend() {
  const send = useScopedSend();
  const { notice, busyToast } = useRuntime();
  const pending = useContext(PendingContext);
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async (event: UiEvent, label?: string): Promise<string | null> => {
      setBusy(true);
      pending?.onBusy?.(true);
      const hideToast = pending?.view === 'toast' ? busyToast(label ?? pending.label) : null;
      try {
        await send(event, label);
        return null;
      } catch (e) {
        // Помилку з кодом уже показав її обробник.
        return notice(e) ? null : errorText(e);
      } finally {
        setBusy(false);
        pending?.onBusy?.(false);
        hideToast?.();
      }
    },
    [send, notice, busyToast, pending],
  );
  return { send: run, busy };
}
