import type { DevicePairBody, DevicePairingCodeStart, DevicePairingPoll } from '@macontrol/contracts';
import { callAgent } from './agent-api';

/**
 * Код із QR → запит «Це ви?» на Mac, далі відповідь Mac («Дозволити» чи «Ні»).
 * `pairPath` — `/api/devices/pair`. `body.key` — публічний ключ пристрою (LAN): з ним пристрій далі підписує канал.
 * Помилка запиту (код протух, Mac недоступний) — виняток; null — очікування скасували.
 */
export async function requestPairing(
  body: DevicePairBody,
  pairPath: string,
  { onWaiting, isCancelled }: { onWaiting: () => void; isCancelled: () => boolean },
): Promise<DevicePairingPoll | null> {
  const { requestId } = await callAgent<{ requestId: string }>(pairPath, { method: 'POST', body: JSON.stringify(body) });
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
  key: string,
  { onCode, isCancelled }: { onCode: (start: DevicePairingCodeStart) => void; isCancelled: () => boolean },
): Promise<DevicePairingPoll | null> {
  const start = await callAgent<DevicePairingCodeStart>(`${pairPath}/code`, { method: 'POST', body: JSON.stringify({ key }) });
  if (isCancelled()) return null;
  onCode(start);
  return waitForPairing(start.requestId, pairPath, isCancelled);
}

export async function requestPairingByProvider(
  adapter: string,
  pairPath: string,
  { onCode, isCancelled }: { onCode: (start: DevicePairingCodeStart) => void; isCancelled: () => boolean },
): Promise<DevicePairingPoll | null> {
  const start = await callAgent<DevicePairingCodeStart>(`${pairPath}/provider`, {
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
  const poll = await callAgent<DevicePairingPoll>(`${pairPath}/${encodeURIComponent(requestId)}`);
  return isCancelled() ? null : poll;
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
