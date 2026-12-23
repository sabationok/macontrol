import type { ReactNode } from 'react';
import { RouteGuard } from '@/live/web-auth/route-guard';

/** Усі сторінки `/app` проходять один guard: хто може їх відкрити, каже таблиця доступу. */
export default function AppLayout({ children }: { children: ReactNode }) {
  return <RouteGuard>{children}</RouteGuard>;
}
