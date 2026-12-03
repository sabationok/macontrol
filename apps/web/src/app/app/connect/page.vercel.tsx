import { Suspense } from 'react';
import { ConnectPage } from '@/live/store/connect-page';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ConnectPage />
    </Suspense>
  );
}
