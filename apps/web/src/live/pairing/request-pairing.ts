import type { DevicePairingCodeStart, DevicePairingPoll } from '@macontrol/contracts';
import { callAgent } from './agent-api';

/**
 * Код із QR → запит «Це ви?» на Mac, далі відповідь Mac («Дозволити» чи «Ні»).
 * `pairPath` — `/api/devices/pair` напряму в агента або `/api/mac/pair` через проксі Vercel.
 * Помилка запиту (код протух, Mac недоступний) — виняток; null — очікування скасували.
 */
export async function requestPairing(
  code: string,
  pairPath: string,
  { onWaiting, isCancelled }: { onWaiting: () => void; isCancelled: () => boolean },
): Promise<DevicePairingPoll | null> {
  const { requestId } = await callAgent<{ requestId: string }>(pairPath, null, { method: 'POST', body: JSON.stringify({ code }) });
  if (isCancelled()) return null;
  onWaiting();
  return waitForPairing(requestId, pairPath, isCancelled);
}

/**
 * «Сполучити кодом» (LAN, пристрій без камери): агент дає короткий код, який Mac покаже в «Це ви?» поруч із запитом.
 * `onCode` отримує код, щоб показати його на сторінці; далі чекаємо відповідь Mac так само, як після QR.
 */
export async function requestPairingByCode(
  pairPath: string,
  { onCode, isCancelled }: { onCode: (start: DevicePairingCodeStart) => void; isCancelled: () => boolean },
): Promise<DevicePairingPoll | null> {
  const start = await callAgent<DevicePairingCodeStart>(`${pairPath}/code`, null, { method: 'POST', body: '{}' });
  if (isCancelled()) return null;
  onCode(start);
  return waitForPairing(start.requestId, pairPath, isCancelled);
}

export async function requestPairingByProvider(
  adapter: string,
  pairPath: string,
  { onCode, isCancelled }: { onCode: (start: DevicePairingCodeStart) => void; isCancelled: () => boolean },
): Promise<DevicePairingPoll | null> {
  const start = await callAgent<DevicePairingCodeStart>(`${pairPath}/provider`, null, {
    method: 'POST',
    body: JSON.stringify({ adapter }),
  });
  if (isCancelled()) return null;
  onCode(start);
  return waitForPairing(start.requestId, pairPath, isCancelled);
}

/**
 * Відповідь Mac на запит сполучення. Опитування (`GET pair/:id` раз на 1,5 с) прибране: правило «без опитування»
 * (spec `state-shape-spec.md` 4б.0). Один запит, цикл не додаємо.
 * TODO(4б.0-server): сервер має віддавати рішення подією (довгий запит `GET pair/:id`, який тримається до рішення, або
 * подія в каналі для ще не впізнаного пристрою). Доки цього немає, `pending` у відповіді значить «рішення ще немає».
 */
async function waitForPairing(requestId: string, pairPath: string, isCancelled: () => boolean): Promise<DevicePairingPoll | null> {
  if (isCancelled()) return null;
  const poll = await callAgent<DevicePairingPoll>(`${pairPath}/${encodeURIComponent(requestId)}`, null);
  return isCancelled() ? null : poll;
}

/** Код одноразовий: беремо з `?code=` (через `/redirects`), для старих QR ще з `#p=`; і прибираємо з адреси. */
export function takePairingCode(): string | null {
  const fromQuery = new URLSearchParams(location.search).get('code');
  const fromHash = new URLSearchParams(location.hash.slice(1)).get('p');
  const code = fromQuery ?? fromHash;
  if (code) history.replaceState(null, '', location.pathname);
  return code;
}
