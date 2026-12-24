import { Suspense } from 'react';
import { EntryLoginPage } from '@/live/web-auth/entry-login-page';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <EntryLoginPage />
    </Suspense>
  );
}
