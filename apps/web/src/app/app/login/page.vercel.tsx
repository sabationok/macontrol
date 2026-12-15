'use client';
import { Suspense } from 'react';
import { LoginFormPage } from '@/live/web-auth/login-form-page';
import { TelegramAutoLogin } from '@/live/web-auth/telegram-auto-login';
import { VERCEL_LOGIN } from '@/live/web-auth/vercel-login';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <TelegramAutoLogin home={VERCEL_LOGIN.home}>
        <LoginFormPage target={VERCEL_LOGIN} />
      </TelegramAutoLogin>
    </Suspense>
  );
}
