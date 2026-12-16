import { useLayoutEffect, useRef, useState } from 'react';

/**
 * Перемикач (вкладки, сегменти), що не вміщається в ширину, стає списком, скільки б у ньому не було пунктів
 * (owner, 2026-12-16: гортати чи обрізати рядок — не відповідь). Хук мірить власний вузол: спершу малює повний
 * перемикач, дивиться, чи він виходить за вузол, і лише тоді віддає `asSelect`. Нова ширина чи нові пункти — міряє знову.
 * `overflows` — чи щось із вмісту `host` не вміщається; `key` — підпис пунктів.
 */
export function useFitSwitch<T extends HTMLElement>(overflows: (host: T) => boolean, key: string) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  const [asSelect, setAsSelect] = useState(false);
  useLayoutEffect(() => {
    const host = ref.current;
    if (!host) return;
    const observer = new ResizeObserver(() => setWidth(host.clientWidth));
    observer.observe(host);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => setAsSelect(false), [key, width]);
  useLayoutEffect(() => {
    const host = ref.current;
    if (host && !asSelect && overflows(host)) setAsSelect(true);
  }, [asSelect, key, width, overflows]);
  return { ref, asSelect };
}

/** Вузол чи будь-що в ньому ширше за свою рамку: рядок, що гортається сам (`.u-seg`), або кнопка, що обрізає підпис. */
export function contentOverflows(host: HTMLElement): boolean {
  return [host, ...host.querySelectorAll<HTMLElement>('*')].some((el) => el.scrollWidth > el.clientWidth + 1);
}
