// TODO(cleanup): move to umbra-ui (ClampText) with the next lib batch, then import it from '@sabationok/umbra-ui' and delete this file.
'use client';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePhone } from './use-phone';

const LINES = 2;
const MORE = 'Більше';

/** Висота одного рядка у пікселях (для `line-height: normal` береться 1.4 від розміру шрифту). */
function lineHeight(el: HTMLElement): number {
  const style = getComputedStyle(el);
  const parsed = parseFloat(style.lineHeight);
  return Number.isFinite(parsed) ? parsed : parseFloat(style.fontSize) * 1.4;
}

/**
 * Довгий другорядний текст (підпис, підказка, примітка): не більше двох рядків, у кінці другого «… Більше» підкреслене.
 * Текст не розкривається на місці: «Більше» відкриває весь текст у popover біля кнопки (десктоп) або в шторці знизу
 * (телефон). Кнопки немає, коли текст влазить. Кнопка зупиняє клік, тож рядок-власник не отримує його.
 */
export function ClampText({ children, className }: { children: string; className?: string }) {
  const text = children;
  const block = useRef<HTMLSpanElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [cut, setCut] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const phone = usePhone();
  const panelId = useId();

  // Міряємо у прихованому дзеркалі (його вміст веде не React): найбільший префікс, з яким «… Більше» ще у два рядки.
  useLayoutEffect(() => {
    const host = block.current;
    const mirror = probe.current;
    if (!host || !mirror) return;
    const measure = () => {
      const limit = lineHeight(host) * LINES + 1;
      const fits = (value: string, more: boolean) => {
        mirror.replaceChildren(document.createTextNode(value));
        if (more) {
          const tail = document.createElement('span');
          tail.textContent = ` ${MORE}`;
          mirror.append(tail);
        }
        return mirror.scrollHeight <= limit;
      };
      if (fits(text, false)) return setCut(null);
      let low = 0;
      let high = text.length;
      while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        if (fits(`${text.slice(0, mid).trimEnd()}…`, true)) low = mid;
        else high = mid - 1;
      }
      setCut(low);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, [text]);

  const close = useCallback(() => {
    setOpen(false);
    trigger.current?.focus();
  }, []);

  return (
    <span ref={block} className={className ? `u-clamp ${className}` : 'u-clamp'}>
      {cut === null ? text : `${text.slice(0, cut).trimEnd()}… `}
      {cut === null ? null : (
        <button
          ref={trigger}
          type="button"
          className="u-clamp-more"
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-controls={open ? panelId : undefined}
          onClick={(event) => {
            event.stopPropagation();
            setOpen((value) => !value);
          }}
          onKeyDown={(event) => event.stopPropagation()}
        >
          {MORE}
        </button>
      )}
      <span ref={probe} className="u-clamp-probe" aria-hidden />
      {open ? <ClampPanel id={panelId} anchor={trigger.current} phone={phone} onClose={close}>{text}</ClampPanel> : null}
    </span>
  );
}

function ClampPanel({ id, anchor, phone, onClose, children }: { id: string; anchor: HTMLElement | null; phone: boolean; onClose: () => void; children: string }) {
  const panel = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    panel.current?.focus();
    if (phone || !anchor) return;
    const rect = anchor.getBoundingClientRect();
    const width = panel.current?.offsetWidth ?? 320;
    const height = panel.current?.offsetHeight ?? 0;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const below = rect.bottom + 6;
    setPlace({ left, top: below + height > window.innerHeight - 8 ? Math.max(8, rect.top - height - 6) : below });
  }, [anchor, phone]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onClose();
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (panel.current?.contains(target) || anchor?.contains(target)) return;
      onClose();
    };
    document.addEventListener('keydown', onKey, true);
    if (!phone) document.addEventListener('pointerdown', onPointer, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onPointer, true);
    };
  }, [anchor, phone, onClose]);

  const body = (
    <div
      ref={panel}
      id={id}
      role="dialog"
      tabIndex={-1}
      className={phone ? 'u-clamp-panel u-dialog' : 'u-clamp-panel'}
      data-sheet={phone || undefined}
      style={phone ? undefined : { top: place?.top ?? -9999, left: place?.left ?? -9999 }}
      onClick={(event) => event.stopPropagation()}
    >
      {children}
    </div>
  );
  return createPortal(
    phone ? (
      <div className="u-overlay u-clamp-sheet" onClick={(event) => { event.stopPropagation(); onClose(); }}>
        {body}
      </div>
    ) : (
      body
    ),
    document.body,
  );
}
