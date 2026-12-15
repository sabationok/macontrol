'use client';
import { DialogHost } from '@/sdui/dialogs';
import { ToastHost } from '@/sdui/toasts';

/** Глобальні хости над усім вікном: діалоги і тости. Монтується один раз у корені (`app/layout.tsx`). */
export function GlobalHosts() {
  return (
    <>
      <DialogHost />
      <ToastHost />
    </>
  );
}
