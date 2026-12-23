'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { accessOf } from '@/live/redirects/route-access';
import { safeNextPath } from '@/live/redirects/safe-next';
import { SoloPage } from '@/shell/solo-page';
import { webAuthApi } from './web-auth-api';

/**
 * Один guard над усіма сторінками `/app`: доступ береться з таблиці `ROUTE_ACCESS`, не зі сторінки.
 * `guest` питає сервер про сесію один раз: є — веде далі, немає (чи сервер мовчить) — показує сторінку входу.
 * Через Tailscale сесію відкриває сам сервер на цьому ж запиті, тож власник зі сторінки входу одразу йде далі.
 * `private` віддає сторінці, бо там стоїть `SessionGate`: він тримає сесію, бездіяльність і вихід, а на LAN
 * перед ним ще сполучення пристрою.
 */
export function RouteGuard({ children }: { children: ReactNode }) {
  const access = accessOf(usePathname());
  if (access === 'guest') return <GuestGate>{children}</GuestGate>;
  return <>{children}</>;
}

function GuestGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [signedOut, setSignedOut] = useState(false);
  useEffect(() => {
    let cancelled = false;
    webAuthApi.session().then(
      () => !cancelled && router.replace(safeNextPath(new URLSearchParams(location.search).get('next'))),
      () => !cancelled && setSignedOut(true),
    );
    return () => {
      cancelled = true;
    };
  }, [router]);
  return signedOut ? <>{children}</> : <SoloPage />;
}
