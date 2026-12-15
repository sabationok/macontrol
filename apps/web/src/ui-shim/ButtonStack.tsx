// TODO(cleanup): move to umbra-ui (ButtonStack) with the next lib batch, then import it from '@sabationok/umbra-ui' and delete this file.
'use client';
import type { ReactNode } from 'react';

/** Кнопки одна під одною на всю ширину картки: список входів (як Next Auth чи Mia ID). */
export function ButtonStack({ children }: { children: ReactNode }) {
  return <div className="u-btn-stack">{children}</div>;
}
