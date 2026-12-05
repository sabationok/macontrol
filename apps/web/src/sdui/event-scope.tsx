'use client';
import type { UiEvent } from '@macontrol/contracts';
import { createContext, useCallback, useContext, useState } from 'react';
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
 * Прапорець «дія летить»: контрол блокується, кнопка стає лоадером, поки сервер не відповів і сторінка не перечиталась.
 * `send` не кидає: повертає текст помилки або null (зона вже показала її).
 */
export function useBusySend() {
  const send = useScopedSend();
  const { notice } = useRuntime();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async (event: UiEvent, label?: string): Promise<string | null> => {
      setBusy(true);
      try {
        await send(event, label);
        return null;
      } catch (e) {
        // Помилку з кодом уже показав її обробник.
        return notice(e) ? null : errorText(e);
      } finally {
        setBusy(false);
      }
    },
    [send, notice],
  );
  return { send: run, busy };
}
