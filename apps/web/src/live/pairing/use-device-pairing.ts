'use client';
import { useCallback, useEffect, useState } from 'react';
import { generateDeviceKey } from '@macontrol/channel';
import { channelKeys } from '@/live/channel/channel-keys';
import { resetChannel } from '@/live/channel/channel-fetch';
import { requestPairing, takePairingLink } from './request-pairing';

/** waiting: код прийнято, чекаємо «Дозволити» на Mac; denied: на Mac відхилили. */
export type PairingStatus = 'checking' | 'paired' | 'unpaired' | 'failed' | 'waiting' | 'denied';

const isPaired = () => channelKeys.device() !== null;

/**
 * Сполучення в LAN: код із QR і ключ сервера (`#k=`) → новий ключ пристрою, його публічна частина йде з кодом →
 * «Дозволити» на Mac → id пристрою і перша сесія. Далі кожен канал пристрій підписує цим ключем.
 */
export function useDevicePairing() {
  const [status, setStatus] = useState<PairingStatus>('checking');

  useEffect(() => {
    const { code, serverKey } = takePairingLink();
    if (!code) {
      setStatus(isPaired() ? 'paired' : 'unpaired');
      return;
    }
    let cancelled = false;
    (async () => {
      // QR іншого Mac (інший ключ сервера): старе сполучення і сесія тут нічого не дають.
      if (serverKey && serverKey !== channelKeys.serverKey()) {
        channelKeys.setServerKey(serverKey);
        channelKeys.forgetDevice();
        channelKeys.setSession(null);
        resetChannel();
      }
      // Новий ключ живе лише тут, поки Mac не скаже «Дозволити»: невдала спроба не ламає старе сполучення.
      const device = generateDeviceKey();
      try {
        const poll = await requestPairing({ code, key: device.publicKey }, '/api/devices/pair', {
          onWaiting: () => setStatus('waiting'),
          isCancelled: () => cancelled,
        });
        if (!poll) return;
        if (poll.status === 'approved' && poll.deviceId != null) {
          channelKeys.saveDevice({ ...device, deviceId: poll.deviceId });
          // Далі — канал, підписаний ключем пристрою; сесію з відповіді він уже зберіг.
          resetChannel();
          setStatus('paired');
        } else {
          setStatus(isPaired() ? 'paired' : poll.status === 'denied' ? 'denied' : 'failed');
        }
      } catch {
        if (cancelled) return;
        // Код протух, але старе сполучення ще може працювати.
        setStatus(isPaired() ? 'paired' : 'failed');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /** Забути пристрій у цьому браузері: ключ, сесія, канал. На Mac його відкликають окремо. */
  const forget = useCallback(() => {
    channelKeys.forgetDevice();
    channelKeys.setSession(null);
    resetChannel();
    setStatus('unpaired');
  }, []);

  return { status, forget };
}
