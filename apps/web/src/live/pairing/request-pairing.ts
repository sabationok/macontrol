import type { DevicePairBody, DevicePairingPoll } from '@macontrol/contracts';
import { callAgent } from './agent-api';

const POLL_MS = 1500;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Код із QR → запит «Це ви?» на Mac, далі опитування, поки там не натиснуть «Дозволити» чи «Ні».
 * `pairPath` — `/api/devices/pair`. `body.key` — публічний ключ пристрою (LAN): з ним пристрій далі підписує канал.
 * Помилка запиту (код протух, Mac недоступний) — виняток; null — опитування скасували.
 */
export async function requestPairing(
  body: DevicePairBody,
  pairPath: string,
  { onWaiting, isCancelled }: { onWaiting: () => void; isCancelled: () => boolean },
): Promise<DevicePairingPoll | null> {
  const { requestId } = await callAgent<{ requestId: string }>(pairPath, { method: 'POST', body: JSON.stringify(body) });
  if (isCancelled()) return null;
  onWaiting();
  while (!isCancelled()) {
    const poll = await callAgent<DevicePairingPoll>(`${pairPath}/${encodeURIComponent(requestId)}`);
    if (poll.status !== 'pending') return poll;
    await sleep(POLL_MS);
  }
  return null;
}

/** Що прийшло в QR: одноразовий код і (LAN) постійний ключ сервера. */
export interface PairingLink {
  code: string | null;
  serverKey: string | null;
}

/** Код одноразовий: беремо з `?code=` (через `/redirects`) або з `#p=`, ключ сервера — з `#k=`; і прибираємо з адреси. */
export function takePairingLink(): PairingLink {
  const hash = new URLSearchParams(location.hash.slice(1));
  const code = new URLSearchParams(location.search).get('code') ?? hash.get('p');
  const serverKey = hash.get('k');
  if (code || serverKey) history.replaceState(null, '', location.pathname);
  return { code, serverKey };
}
