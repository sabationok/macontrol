// TODO(cleanup): move to umbra-ui (Modal) with the next lib batch, then import it from '@sabationok/umbra-ui' and delete this file.
'use client';
import { X } from 'lucide-react';
import { Button, IconButton } from '@sabationok/umbra-ui';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

/** Open modals, last on top: Escape closes only the top one (a confirm over a settings modal). */
const stack: string[] = [];

/**
 * Modal shell with three zones: a header (title, a badge beside it, close), a body that scrolls on its own and a
 * footer with the actions (secondary first, primary last). Sized to its content up to the window's height. Escape,
 * the close button and a click on the scrim go through one close path (`onClose`) — for a modal with changes that is
 * «Скасувати». With `confirmDiscard` and `dirty` that path first asks «Зміни не збережено — закрити?».
 */
export function Modal({ title, badge, onClose, actions, cancel, children, closeLabel = 'Закрити', confirmDiscard, dirty }: {
  title: string;
  /** Beside the title: a status badge («Від акумулятора»). */
  badge?: ReactNode;
  onClose: () => void;
  /** The footer: secondary actions first, the primary one last. */
  actions?: ReactNode;
  /** A «Скасувати» button first in the footer, on the same close path as Escape, the close button and the scrim. */
  cancel?: string;
  children?: ReactNode;
  closeLabel?: string;
  /** Unsaved changes are not dropped silently: a close with `dirty` asks first. */
  confirmDiscard?: boolean;
  dirty?: boolean;
}) {
  const id = useId();
  const [asking, setAsking] = useState(false);
  const requestClose = () => (confirmDiscard && dirty ? setAsking(true) : onClose());
  const close = useRef(requestClose);
  close.current = requestClose;
  useEffect(() => {
    stack.push(id);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || stack[stack.length - 1] !== id) return;
      event.preventDefault();
      close.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(id), 1);
    };
  }, [id]);
  return (
    <div className="u-overlay" onPointerDown={(event) => event.target === event.currentTarget && requestClose()}>
      <div className="u-modal" role="dialog" aria-modal="true" aria-label={title}>
        <header className="u-modal-head">
          <h2>{title}</h2>
          {badge}
          <IconButton className="u-icon-btn u-modal-close" icon={X} label={closeLabel} onClick={requestClose} />
        </header>
        {children ? <div className="u-modal-body">{children}</div> : null}
        {actions || cancel ? (
          <footer className="u-modal-foot">
            {cancel ? <Button variant="ghost" onClick={requestClose}>{cancel}</Button> : null}
            {actions}
          </footer>
        ) : null}
      </div>
      {asking ? (
        <Modal
          title="Зміни не збережено — закрити?"
          onClose={() => setAsking(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setAsking(false)}>Лишитись</Button>
              <Button variant="accent" onClick={() => (setAsking(false), onClose())}>Закрити</Button>
            </>
          }
        />
      ) : null}
    </div>
  );
}
