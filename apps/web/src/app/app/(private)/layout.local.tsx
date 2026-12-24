import type { ReactNode } from 'react';
import { PrivateGuard } from '@/live/web-auth/private-guard';

/** Приватна зона: усе, що потребує сесії. Без сесії сюди не пускає. */
export default function PrivateLayout({ children }: { children: ReactNode }) {
  return <PrivateGuard>{children}</PrivateGuard>;
}
