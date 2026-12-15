'use client';
import type { DevicePairingCodeStart, DevicePairingPoll } from '@macontrol/contracts';
import { generateDeviceKey, type DeviceKey } from '@macontrol/channel';
import { useCallback, useEffect, useRef, useState } from 'react';
import { deviceKeys } from '@/live/protection/device-keys';
import { resetProtection } from '@/live/protection/protected-fetch';
import { PAIRING_EXPIRED, toPairingFailure, type PairingFailure } from './pairing-failure';
import { requestPairing, requestPairingByCode, takePairingLink } from './request-pairing';

/** waiting: код прийнято, чекаємо «Дозволити» на Mac; denied: на Mac відхилили. */
export type PairingStatus = 'checking' | 'paired' | 'unpaired' | 'failed' | 'waiting' | 'denied';

const isPaired = () => deviceKeys.device() !== null;

/**
 * Сполучення в LAN: код із QR і ключ сервера (`#k=`) або код «Сполучити кодом» → новий ключ пристрою, його публічна
 * частина йде з запитом → «Дозволити» на Mac → id пристрою і перша сесія. Далі кожен запит пристрій підписує цим ключем.
 */
export function useDevicePairing() {
  const [status, setStatus] = useState<PairingStatus>('checking');
  const [failure, setFailure] = useState<PairingFailure | null>(null);
  /** Код «Сполучити кодом», поки на Mac його звіряють. */
  const [pairingStart, setPairingStart] = useState<DevicePairingCodeStart | null>(null);
  const activeAttempt = useRef<{ cancelled: boolean } | null>(null);

  /** Mac відповів: зберігаємо ключ пристрою лише при «Дозволити», невдала спроба не ламає старе сполучення. */
  const finish = useCallback((poll: DevicePairingPoll, device: DeviceKey) => {
    if (poll.status === 'approved' && poll.deviceId != null) {
      deviceKeys.saveDevice({ ...device, deviceId: poll.deviceId });
      // Далі запити підписує ключ пристрою.
      resetProtection();
      setStatus('paired');
      return;
    }
    if (!isPaired() && poll.status !== 'denied') setFailure(PAIRING_EXPIRED);
    setStatus(isPaired() ? 'paired' : poll.status === 'denied' ? 'denied' : 'failed');
  }, []);

  useEffect(() => {
    const { code, serverKey } = takePairingLink();
    if (!code) {
      setStatus(isPaired() ? 'paired' : 'unpaired');
      return;
    }
    const run = { cancelled: false };
    activeAttempt.current = run;
    setFailure(null);
    // Код міняємо на запит, а далі чекаємо, поки на Mac натиснуть «Дозволити», як у месенджерах.
    (async () => {
      // QR іншого Mac (інший ключ сервера): старе сполучення і сесія тут нічого не дають.
      if (serverKey && serverKey !== deviceKeys.serverKey()) {
        deviceKeys.setServerKey(serverKey);
        deviceKeys.forgetDevice();
        resetProtection();
      }
      const device = generateDeviceKey();
      try {
        const poll = await requestPairing({ code, key: device.publicKey }, '/api/devices/pair', {
          onWaiting: () => setStatus('waiting'),
          isCancelled: () => run.cancelled,
        });
        if (!poll || run.cancelled) return;
        finish(poll, device);
      } catch (error) {
        if (run.cancelled) return;
        // Код протух, але старе сполучення ще може працювати.
        if (!isPaired()) setFailure(toPairingFailure(error));
        setStatus(isPaired() ? 'paired' : 'failed');
      }
    })();
    return () => {
      run.cancelled = true;
    };
  }, [finish]);

  /** Пристрій без камери: просимо в агента код і чекаємо, поки на Mac його звірять і натиснуть «Дозволити». */
  const pairByCode = useCallback(() => {
    if (activeAttempt.current) activeAttempt.current.cancelled = true;
    const run = { cancelled: false };
    activeAttempt.current = run;
    setFailure(null);
    setPairingStart(null);
    setStatus('waiting');
    const device = generateDeviceKey();
    requestPairingByCode('/api/devices/pair', device.publicKey, {
      onCode: (start) => !run.cancelled && setPairingStart(start),
      isCancelled: () => run.cancelled,
    })
      .then((poll) => {
        if (!poll || run.cancelled) return;
        finish(poll, device);
      })
      .catch((error: unknown) => {
        if (run.cancelled) return;
        setFailure(toPairingFailure(error));
        setStatus('failed');
      });
  }, [finish]);

  /** Забути пристрій у цьому браузері: ключ і конфіг захисту. На Mac його відкликають окремо. */
  const forget = useCallback(() => {
    if (activeAttempt.current) activeAttempt.current.cancelled = true;
    setFailure(null);
    setPairingStart(null);
    deviceKeys.forgetDevice();
    resetProtection();
    setStatus('unpaired');
  }, []);

  return { status, failure, pairingStart, pairByCode, forget };
}
