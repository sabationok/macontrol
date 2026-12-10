'use client';
import { useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button, Dialog, type ButtonVariant } from '@sabationok/umbra-ui';

/**
 * Глобальні діалоги (owner, 2026-12-09): підтвердження, повідомлення і модалки сторінки малюються один раз над усім
 * вікном (`<DialogHost />` в оболонці), не в рамці картки, з якої їх викликали. Пресети — як `window.confirm` /
 * `window.alert`, лише в стилі аппки: `dialogs.confirm(...)` повертає Promise<boolean>, `dialogs.alert(...)` — коли
 * закрили. Локальний діалог (у рамці) — лише коли вузол каже про це явно; поки таких немає.
 */
export interface ConfirmPreset {
  title: string;
  text?: string;
  ok?: string;
  cancel?: string;
  variant?: ButtonVariant;
}

export interface AlertPreset {
  title: string;
  text?: string;
  ok?: string;
}

interface Entry {
  id: number;
  render: (close: () => void) => ReactNode;
}

let entries: readonly Entry[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

function push(render: Entry['render']): () => void {
  const id = nextId++;
  const close = () => {
    entries = entries.filter((entry) => entry.id !== id);
    emit();
  };
  entries = [...entries, { id, render }];
  emit();
  return close;
}

export const dialogs = {
  confirm(preset: ConfirmPreset): Promise<boolean> {
    return new Promise((resolve) => {
      push((close) => {
        const answer = (value: boolean) => {
          close();
          resolve(value);
        };
        return (
          <Dialog
            title={preset.title}
            onClose={() => answer(false)}
            actions={
              <>
                <Button variant="ghost" onClick={() => answer(false)}>{preset.cancel ?? 'Скасувати'}</Button>
                <Button variant={preset.variant ?? 'accent'} onClick={() => answer(true)}>{preset.ok ?? 'Гаразд'}</Button>
              </>
            }
          >
            {preset.text ? <p>{preset.text}</p> : null}
          </Dialog>
        );
      });
    });
  },
  alert(preset: AlertPreset): Promise<void> {
    return new Promise((resolve) => {
      push((close) => {
        const done = () => {
          close();
          resolve();
        };
        return (
          <Dialog title={preset.title} onClose={done} actions={<Button variant="accent" onClick={done}>{preset.ok ?? 'Гаразд'}</Button>}>
            {preset.text ? <p>{preset.text}</p> : null}
          </Dialog>
        );
      });
    });
  },
  /** Довільна модалка (вміст вузла сторінки); повертає `close`. */
  open(render: (close: () => void) => ReactNode): () => void {
    return push(render);
  },
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Один на вікно: оболонка ставить його поруч із тостами. */
export function DialogHost() {
  const list = useSyncExternalStore(subscribe, () => entries, () => entries);
  if (list.length === 0 || typeof document === 'undefined') return null;
  return createPortal(
    <>
      {list.map((entry) => (
        <DialogSlot key={entry.id} entry={entry} />
      ))}
    </>,
    document.body,
  );
}

function DialogSlot({ entry }: { entry: Entry }) {
  const close = () => {
    entries = entries.filter((other) => other.id !== entry.id);
    emit();
  };
  return <>{entry.render(close)}</>;
}
