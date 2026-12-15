'use client';
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button, type ButtonVariant } from '@sabationok/umbra-ui';
import { Modal } from '@/ui-shim/Modal';
import { CheckField } from '@/ui-shim/CheckField';
import { CopyValue } from '@/ui-shim/CopyValue';

/**
 * Глобальні діалоги (owner, 2026-12-09): підтвердження, повідомлення і модалки сторінки малюються один раз над усім
 * вікном (`<DialogHost />` в оболонці), не в рамці картки, з якої їх викликали. Пресети — як `window.confirm` /
 * `window.alert`, лише в стилі аппки: `dialogs.confirm(...)` повертає Promise<ConfirmResult>, `dialogs.alert(...)` — коли
 * закрили. Локальний діалог (у рамці) — лише коли вузол каже про це явно; поки таких немає.
 * Форма як у umbra-ui (`dialogs`, dev): `{ confirmed, dontAskAgain }`, щоб перехід на бібліотеку був лише зміною імпорту.
 */
export interface ConfirmPreset {
  title: string;
  text?: string;
  ok?: string;
  cancel?: string;
  variant?: ButtonVariant;
  /** Галочка «Більше не показувати»; `dontAskAgain` у відповіді — її стан при закритті. */
  dontAskAgain?: { label: string };
  /** Що користувач копіює: показується окремим рядком з кнопкою копіювання, не в тексті. */
  copy?: { value: string; label?: string };
}

export interface ConfirmResult {
  confirmed: boolean;
  dontAskAgain: boolean;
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
  confirm(preset: ConfirmPreset): Promise<ConfirmResult> {
    return new Promise((resolve) => {
      push((close) => {
        const answer = (confirmed: boolean, dontAskAgain: boolean) => {
          close();
          resolve({ confirmed, dontAskAgain });
        };
        return <ConfirmModal preset={preset} onAnswer={answer} />;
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
          <Modal title={preset.title} onClose={done} actions={<Button variant="accent" onClick={done}>{preset.ok ?? 'Гаразд'}</Button>}>
            {preset.text ? <p>{preset.text}</p> : null}
          </Modal>
        );
      });
    });
  },
  /** Довільна модалка (вміст вузла сторінки); повертає `close`. */
  open(render: (close: () => void) => ReactNode): () => void {
    return push(render);
  },
};

function ConfirmModal({ preset, onAnswer }: { preset: ConfirmPreset; onAnswer: (confirmed: boolean, dontAskAgain: boolean) => void }) {
  const [ticked, setTicked] = useState(false);
  return (
    <Modal
      title={preset.title}
      onClose={() => onAnswer(false, ticked)}
      actions={
        <>
          <Button variant="ghost" onClick={() => onAnswer(false, ticked)}>{preset.cancel ?? 'Скасувати'}</Button>
          <Button variant={preset.variant ?? 'accent'} onClick={() => onAnswer(true, ticked)}>{preset.ok ?? 'Гаразд'}</Button>
        </>
      }
    >
      {preset.text ? <p>{preset.text}</p> : null}
      {preset.copy ? <CopyValue value={preset.copy.value} label={preset.copy.label} /> : null}
      {preset.dontAskAgain ? <CheckField checked={ticked} onChange={setTicked} label={preset.dontAskAgain.label} /> : null}
    </Modal>
  );
}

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
