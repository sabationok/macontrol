'use client';

import type { ReactNode } from 'react';
import { IconProvider } from '@sabationok/umbra-ui';
import { resolveSymbolIcon } from '@/lib/icons';

/** Іконки Umbra (`SymbolIcon`) беруться з мапи SF-символів MaControl. Клієнтська обгортка: функцію не передати з серверного layout. */
export function IconsProvider({ children }: { children: ReactNode }) {
  return <IconProvider resolve={resolveSymbolIcon}>{children}</IconProvider>;
}
