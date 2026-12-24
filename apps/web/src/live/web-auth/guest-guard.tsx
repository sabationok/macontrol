'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { safeNextPath } from '@/live/redirects/safe-next';
import { SoloPage } from '@/shell/solo-page';
import { webAuthApi } from './web-auth-api';

/**
 * Гард зони входу (`app/app/(guest)`): питає сервер про сесію один раз. Є сесія → далі (`?next` або головна),
 * сторінку не рендерить; немає → рендерить. Через Tailscale сесію відкриває сам сервер на цьому ж запиті.
 */
export function GuestGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [guest, setGuest] = useState(false);
  useEffect(() => {
    let cancelled = false;
    webAuthApi.session().then(
      () => !cancelled && router.replace(safeNextPath(new URLSearchParams(location.search).get('next'))),
      () => !cancelled && setGuest(true),
    );
    return () => {
      cancelled = true;
    };
  }, [router]);
  return guest ? <>{children}</> : <SoloPage />;
}
