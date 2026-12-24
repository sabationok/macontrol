'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { SidebarFoot, SidebarHost, SidebarNav, type SidebarProps } from './sidebar';
import type { SidebarNode } from '../nav/nav-of';

/** Ширина, де меню стає висувним (та сама, що в `shell.css`). */
const DRAWER_QUERY = '(max-width: 820px)';

interface Dropdown {
  node: SidebarNode;
  top: number;
  left: number;
}

/**
 * Варіант меню `b` (`?ui_test=b`): на вузькому екрані меню не ховається повністю, а стоїть смужкою іконок. Тап по
 * значку Mac розгортає повне меню (те саме, з акордеоном). Іконка з підпунктами відкриває поруч дропдаун: пункт
 * модуля і його діти; без підпунктів — одразу свою сторінку. На широкому екрані — звичайне меню.
 */
export function RailSidebar(props: SidebarProps) {
  const narrow = useNarrow();
  const [dropdown, setDropdown] = useState<Dropdown>();
  const rail = narrow && !props.open;

  useEffect(() => {
    if (!rail) setDropdown(undefined);
  }, [rail]);
  useEffect(() => {
    if (!dropdown) return;
    const close = () => setDropdown(undefined);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', close);
    };
  }, [dropdown]);

  const openChildren = (node: SidebarNode, anchor: HTMLElement) => {
    if (dropdown?.node.page.id === node.page.id) return setDropdown(undefined);
    const box = anchor.getBoundingClientRect();
    setDropdown({ node, top: box.top, left: box.right + 6 });
  };
  const pick = (id: string) => {
    setDropdown(undefined);
    props.onNavigate(id);
  };

  return (
    <aside className="s-side" data-rail={rail ? 'true' : undefined}>
      <SidebarHost {...props} onIconClick={rail ? props.onOpen : undefined} />
      <SidebarNav {...props} onChildren={rail ? openChildren : undefined} />
      <SidebarFoot sideNote={props.sideNote} />
      {dropdown
        ? createPortal(
            <>
              <div className="s-rail-shield" onClick={() => setDropdown(undefined)} />
              <div className="u-menu s-rail-menu" role="menu" style={{ top: dropdown.top, left: dropdown.left }}>
                {[dropdown.node.page, ...dropdown.node.children].map((p) => (
                  <button key={p.id} type="button" role="menuitem" data-active={p.id === props.current ? 'true' : undefined} onClick={() => pick(p.id)}>
                    {props.labelOf(p)}
                  </button>
                ))}
              </div>
            </>,
            document.body,
          )
        : null}
    </aside>
  );
}

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const media = window.matchMedia(DRAWER_QUERY);
    const update = () => setNarrow(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return narrow;
}
