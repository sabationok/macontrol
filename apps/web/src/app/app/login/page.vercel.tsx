'use client';
import { Suspense } from 'react';
import { LoginFormPage } from '@/live/web-auth/login-form-page';
import { VERCEL_LOGIN } from '@/live/web-auth/vercel-login';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <LoginFormPage target={VERCEL_LOGIN} />
    </Suspense>
  );
}
