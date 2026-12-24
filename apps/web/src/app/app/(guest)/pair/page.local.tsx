'use client';
import { Suspense, useState } from 'react';
import { LanPairingPage } from '@/live/pairing/lan-pairing-page';
import { TailnetPairingPage } from '@/live/pairing/tailnet-pairing-page';
import { isTailnetHost } from '@/live/tailnet-host';

/** Сполучення цього пристрою: через Tailscale — підтвердження провайдером, у LAN — код із QR Mac. */
export default function Page() {
  const [tailnet] = useState(isTailnetHost);
  return <Suspense fallback={null}>{tailnet ? <TailnetPairingPage /> : <LanPairingPage />}</Suspense>;
}
