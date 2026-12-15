'use client';
import type { DevicePairingCodeStart } from '@macontrol/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PAIRING_EXPIRED, toPairingFailure, type PairingFailure } from './pairing-failure';
import { requestPairing, requestPairingByCode, takePairingCode } from './request-pairing';

const TOKEN_KEY = 'macontrol:deviceToken';
/** TODO(cutover): ключ до перейменування проєкту; прибрати, коли всі браузери вже перечитали токен (після 2026-12). */
const LEGACY_TOKEN_KEY = 'awake.deviceToken';

/** waiting: код прийнято, чекаємо «Дозволити» на Mac; denied: на Mac відхилили. */
export type PairingStatus = 'checking' | 'paired' | 'unpaired' | 'failed' | 'waiting' | 'denied';

function readToken(): string | null {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) return token;
    // Один раз переносимо токен зі старого ключа, щоб браузер не довелося сполучати заново.
    const legacy = localStorage.getItem(LEGACY_TOKEN_KEY);
    if (legacy) {
      localStorage.setItem(TOKEN_KEY, legacy);
      localStorage.removeItem(LEGACY_TOKEN_KEY);
    }
    return legacy;
  } catch {
    return null;
  }
}

function saveToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* приватний режим: токен житиме лише до перезавантаження */
  }
}

/** Сполучення з агентом: код із #p= міняємо на запит, а після підтвердження на Mac — на токен пристрою. */
export function useDevicePairing() {
  const [token, setToken] = useState<string | null>(null);
  const [status, setStatus] = useState<PairingStatus>('checking');
  const [failure, setFailure] = useState<PairingFailure | null>(null);
  /** Код «Сполучити кодом», поки на Mac його звіряють. */
  const [pairingStart, setPairingStart] = useState<DevicePairingCodeStart | null>(null);
  const activeAttempt = useRef<{ cancelled: boolean } | null>(null);

  useEffect(() => {
    const code = takePairingCode();
    const saved = readToken();
    if (!code) {
      setToken(saved);
      setStatus(saved ? 'paired' : 'unpaired');
      return;
    }
    const run = { cancelled: false };
    activeAttempt.current = run;
    setFailure(null);
    // Код міняємо на запит, а далі чекаємо, поки на Mac натиснуть «Дозволити», як у месенджерах.
    (async () => {
      try {
        const poll = await requestPairing(code, '/api/devices/pair', {
          onWaiting: () => setStatus('waiting'),
          isCancelled: () => run.cancelled,
        });
        if (!poll || run.cancelled) return;
        if (poll.status === 'approved' && poll.token) {
          saveToken(poll.token);
          setToken(poll.token);
          setStatus('paired');
        } else {
          if (!saved && poll.status !== 'denied') setFailure(PAIRING_EXPIRED);
          setToken(saved);
          setStatus(saved ? 'paired' : poll.status === 'denied' ? 'denied' : 'failed');
        }
      } catch (error) {
        if (run.cancelled) return;
        if (!saved) setFailure(toPairingFailure(error));
        setToken(saved);
        setStatus(saved ? 'paired' : 'failed');
      }
    })();
    return () => {
      run.cancelled = true;
    };
  }, []);

  useEffect(() => () => void (activeAttempt.current && (activeAttempt.current.cancelled = true)), []);

  const adopt = useCallback((next: string) => {
    setFailure(null);
    saveToken(next);
    setToken(next);
    setStatus('paired');
  }, []);

  /** Пристрій без камери: просимо в агента код і чекаємо, поки на Mac його звірять і натиснуть «Дозволити». */
  const pairByCode = useCallback(() => {
    if (activeAttempt.current) activeAttempt.current.cancelled = true;
    const run = { cancelled: false };
    activeAttempt.current = run;
    setFailure(null);
    setPairingStart(null);
    setStatus('waiting');
    requestPairingByCode('/api/devices/pair', { onCode: (start) => !run.cancelled && setPairingStart(start), isCancelled: () => run.cancelled })
      .then((poll) => {
        if (!poll || run.cancelled) return;
        if (poll.status === 'approved' && poll.token) adopt(poll.token);
        else if (poll.status === 'denied') setStatus('denied');
        else {
          setFailure(PAIRING_EXPIRED);
          setStatus('failed');
        }
      })
      .catch((error: unknown) => {
        if (run.cancelled) return;
        setFailure(toPairingFailure(error));
        setStatus('failed');
      });
  }, [adopt]);

  const forget = useCallback(() => {
    if (activeAttempt.current) activeAttempt.current.cancelled = true;
    setFailure(null);
    saveToken(null);
    setToken(null);
    setPairingStart(null);
    setStatus('unpaired');
  }, []);

  return { status, failure, token, pairingStart, pairByCode, adopt, forget };
}
