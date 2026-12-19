// TEMP umbra-ui shim — target: @sabationok/umbra-ui SlidingIndicator
'use client';
import { useLayoutEffect, useRef, useState, type CSSProperties, type ElementType, type ReactNode } from 'react';

interface Box {
  y: number;
  x: number;
  w: number;
  h: number;
}

interface Props {
  /** Що змінюється, коли підсвітка має поїхати до іншого пункту (напр. id відкритої сторінки). */
  activeKey?: string;
  /** Тег контейнера; за замовчуванням `div`. */
  as?: ElementType;
  className?: string;
  children: ReactNode;
}

/**
 * Одна підсвітка активного пункту на весь список: лежить під пунктами в тому ж контейнері й плавно їде до
 * елемента з `data-sliding-target`. Це не шар view transition, тож не перекриває підписи (відмінність від
 * `.u-pill`). Контейнер сам прокручується або ні: позиція рахується в координатах його вмісту.
 */
export function SlidingIndicator({ activeKey, as: Tag = 'div', className, children }: Props) {
  const host = useRef<HTMLElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const measure = () => {
      const target = el.querySelector<HTMLElement>('[data-sliding-target]');
      if (!target) return setBox(null);
      const a = el.getBoundingClientRect();
      const b = target.getBoundingClientRect();
      const next = { y: b.top - a.top + el.scrollTop, x: b.left - a.left + el.scrollLeft, w: b.width, h: b.height };
      setBox((prev) => (prev && prev.y === next.y && prev.x === next.x && prev.w === next.w && prev.h === next.h ? prev : next));
    };
    measure();
    const frame = requestAnimationFrame(() => setReady(true));
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [activeKey]);

  const style: CSSProperties | undefined = box
    ? { width: box.w, height: box.h, transform: `translate(${box.x}px, ${box.y}px)` }
    : undefined;
  return (
    <Tag ref={host} className={['u-slide-host', className].filter(Boolean).join(' ')}>
      <span className="u-slide-indicator" data-ready={ready ? 'true' : undefined} hidden={!box} style={style} aria-hidden="true" />
      {children}
    </Tag>
  );
}
