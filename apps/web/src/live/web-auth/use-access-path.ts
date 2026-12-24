'use client';
import type { AccessPathInfo } from '@macontrol/contracts';
import { useEffect, useState } from 'react';
import { accessApi } from './web-auth-api';

/** Шлях запиту до агента (`/api/devices/path`): що він бачить, а не ім'я хоста в адресі. Недоступний агент — як чужий пристрій. */
export function useAccessPath(): AccessPathInfo['path'] | null {
  const [path, setPath] = useState<AccessPathInfo['path'] | null>(null);
  useEffect(() => {
    let cancelled = false;
    accessApi
      .path()
      .then((info) => !cancelled && setPath(info.path))
      .catch(() => !cancelled && setPath('lan'));
    return () => {
      cancelled = true;
    };
  }, []);
  return path;
}
