import type { ReactNode } from 'react';
import { GuestGuard } from '@/live/web-auth/guest-guard';

/** Зона входу: вхід і сполучення. Із живою сесією сюди не пускає. */
export default function GuestLayout({ children }: { children: ReactNode }) {
  return <GuestGuard>{children}</GuestGuard>;
}
