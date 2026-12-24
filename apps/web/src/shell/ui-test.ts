'use client';
import { useEffect, useState } from 'react';

const KEY = 'macontrol:ui_test';

/**
 * Варіант UI для проби: `?ui_test=b` у адресі вмикає варіант `b` до кінця сесії вкладки (переходи сторінками
 * стирають query, тож значення тримається в sessionStorage); `?ui_test=a` чи `?ui_test=` вертає звичайний.
 * Каркас міняє компонент за цим значенням, решта UI про нього не знає.
 * TODO(cleanup): прибрати разом з останнім варіантом на пробі.
 */
export function useUiTest(): string | undefined {
  const [variant, setVariant] = useState<string>();
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    if (query.has('ui_test')) {
      const next = query.get('ui_test') ?? '';
      if (next && next !== 'a') sessionStorage.setItem(KEY, next);
      else sessionStorage.removeItem(KEY);
    }
    setVariant(sessionStorage.getItem(KEY) ?? undefined);
  }, []);
  return variant;
}
