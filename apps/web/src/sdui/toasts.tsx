'use client';
import { useSyncExternalStore } from 'react';
import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from 'lucide-react';
import { Spinner } from '@sabationok/umbra-ui';
import type { LogType, Toast } from '@/sdui/runtime';

/**
 * Глобальні тости (owner, 2026-12-11): як діалоги — модульний стор, один `<ToastHost />` над усім вікном (в корені,
 * поруч з `<DialogHost />`), не в оболонці й не в рантаймі SDUI. Тости на 3,2 с (помилка — 6 с), не більше трьох.
 */
let list: readonly Toast[] = [];
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const setList = (next: readonly Toast[]) => {
  list = next;
  emit();
};

function show(type: LogType, title: string, detail: string) {
  const id = ++seq;
  setList([...list.slice(-2), { id, type, title, detail }]);
  setTimeout(() => setList(list.filter((item) => item.id !== id)), type === 'error' ? 6000 : 3200);
}

/** Тост-лоадер на час дії; повертає, як його прибрати. */
function busy(title: string): () => void {
  const id = ++seq;
  setList([...list.slice(-2), { id, type: 'info', title, detail: 'Чекаю відповіді…', busy: true }]);
  return () => setList(list.filter((item) => item.id !== id));
}

export const toasts = { show, busy };

const LOG_ICON: Record<LogType, LucideIcon> = { info: Info, success: CircleCheck, warning: TriangleAlert, error: CircleAlert };

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Один на вікно: монтується в корені (`GlobalHosts`). */
export function ToastHost() {
  const items = useSyncExternalStore(subscribe, () => list, () => list);
  return (
    <div className="u-toasts" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className="u-toast" data-type={t.type} role={t.type === 'error' ? 'alert' : undefined}>
          {t.busy ? (
            <Spinner label={t.title} />
          ) : (
            (() => {
              const Icon = LOG_ICON[t.type];
              return <Icon />;
            })()
          )}
          <div>
            <b>{t.title}</b>
            <small>{t.detail}</small>
          </div>
        </div>
      ))}
    </div>
  );
}
