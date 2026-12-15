// TODO(cleanup): move to umbra-ui (ClampText) with the next lib batch, then import it from '@sabationok/umbra-ui' and delete this file.
'use client';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Довгий другорядний текст (підпис, підказка, примітка): два рядки з «…», далі «Більше…» розкриває на місці, «Менше»
 * складає. Кнопка є лише тоді, коли текст справді не влазить у два рядки.
 */
export function ClampText({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [overflow, setOverflow] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const measure = () => setOverflow(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [open, children]);

  return (
    <div className={className ? `u-clamp-block ${className}` : 'u-clamp-block'}>
      <div ref={ref} className="u-clamp" data-open={open || undefined}>
        {children}
      </div>
      {overflow ? (
        <button type="button" className="u-clamp-more" onClick={() => setOpen((value) => !value)}>
          {open ? 'Менше' : 'Більше…'}
        </button>
      ) : null}
    </div>
  );
}
