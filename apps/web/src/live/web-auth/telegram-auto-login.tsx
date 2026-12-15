'use client';
// TODO(cleanup): тимчасовий вхід Vercel-збірки, поки в неї немає ключа до Envify і справжньої авторизації (Nest auth).
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { safeNextPath } from '@/live/redirects/safe-next';
import { telegramInitData, useHostType } from '@/shell/host/host';

/**
 * У Telegram Mini App власник входить сам: підписане `initData` іде на `/api/auth/telegram`, сервер Vercel перевіряє
 * підпис Telegram і що це власник. Вдалося — далі за `next`; ні (чужий акаунт, застаріло) — звичайна форма входу.
 */
export function TelegramAutoLogin({ home, children }: { home: string; children: ReactNode }) {
  const host = useHostType();
  const router = useRouter();
  const next = safeNextPath(useSearchParams().get('next'), home);
  const [state, setState] = useState<'idle' | 'trying' | 'failed'>('idle');

  useEffect(() => {
    if (host !== 'telegram' || state !== 'idle') return;
    const initData = telegramInitData();
    if (!initData) return;
    setState('trying');
    void fetch('/api/auth/telegram', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ initData }) })
      .then((res) => (res.ok ? router.replace(next) : setState('failed')))
      .catch(() => setState('failed'));
  }, [host, state, next, router]);

  return state === 'trying' ? null : <>{children}</>;
}
