'use client';
import type { UiPageInfo } from '@macontrol/contracts';
import { Power, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { IconButton, SymbolIcon } from '@sabationok/umbra-ui';
import { SlidingIndicator } from '@/ui-shim/SlidingIndicator';
import type { SidebarNode, SidebarSection } from '../nav/nav-of';
import { WEB_BUILD_LABEL } from '../web-build';

/** Що каркас дає бічному меню; варіанти меню (`Sidebar`, `RailSidebar`) беруть ті самі пропси й міняються без змін у каркасі. */
export interface SidebarProps {
  title: string;
  host?: string;
  hasMac: boolean;
  online: boolean;
  sections: SidebarSection[];
  /** Id відкритої сторінки. */
  current?: string;
  /** Верхній пункт, у якому лежить відкрита сторінка. */
  inside?: string;
  disabledOf: (page: UiPageInfo) => string | undefined;
  labelOf: (page: UiPageInfo) => string;
  onNavigate: (id: string) => void;
  /** Меню розгорнуте на вузькому екрані. */
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  sideNote?: ReactNode;
}

/** Картка Mac угорі меню. `onIconClick` робить значок кнопкою (смужка іконок розгортає ним меню). */
export function SidebarHost({
  title,
  host,
  hasMac,
  online,
  onClose,
  onIconClick,
}: Pick<SidebarProps, 'title' | 'host' | 'hasMac' | 'online' | 'onClose'> & {
  onIconClick?: () => void;
}) {
  const icon = <Power />;
  return (
    <div className="s-host">
      {onIconClick ? (
        <button type="button" className="s-host-icon" data-online={online ? 'true' : undefined} aria-label="Розгорнути меню" onClick={onIconClick}>
          {icon}
        </button>
      ) : (
        <span className="s-host-icon" data-online={online ? 'true' : undefined}>
          {icon}
        </span>
      )}
      <div>
        <b>{title}</b>
        <small>
          {host ?? 'Mac'}
          {hasMac ? ` · ${online ? 'онлайн' : 'офлайн'}` : null}
        </small>
      </div>
      <IconButton className="u-icon-btn s-close" icon={X} label="Закрити меню" onClick={onClose} />
    </div>
  );
}

/** Групи пунктів із підсвіткою відкритого. `onChildren` — що робить пункт із дітьми замість переходу (дропдаун смужки). */
export function SidebarNav({
  sections,
  current,
  inside,
  disabledOf,
  labelOf,
  onNavigate,
  onChildren,
}: Pick<SidebarProps, 'sections' | 'current' | 'inside' | 'disabledOf' | 'labelOf' | 'onNavigate'> & {
  onChildren?: (node: SidebarNode, anchor: HTMLElement) => void;
}) {
  return (
    <SlidingIndicator as="nav" activeKey={current}>
      {sections.map((section) => (
        <div key={section.key} className="s-group">
          {section.key === 'system' ? <span className="s-group-title">Система</span> : null}
          {section.nodes.map((n) => (
            <NavNode
              key={n.page.id}
              node={n}
              current={current}
              inside={inside}
              disabledOf={disabledOf}
              labelOf={labelOf}
              onNavigate={onNavigate}
              onChildren={onChildren}
            />
          ))}
        </div>
      ))}
    </SlidingIndicator>
  );
}

/** Низ меню: примітка (Vercel / demo) і збірка вебу. */
export function SidebarFoot({ sideNote }: Pick<SidebarProps, 'sideNote'>) {
  return (
    <>
      {sideNote ? <div className="s-side-note">{sideNote}</div> : null}
      <small className="s-side-build">{WEB_BUILD_LABEL}</small>
    </>
  );
}

/** Бічне меню як є: на вузькому екрані ховається повністю і виїжджає по бургеру. */
export function Sidebar(props: SidebarProps) {
  return (
    <aside className="s-side">
      <SidebarHost {...props} />
      <SidebarNav {...props} />
      <SidebarFoot sideNote={props.sideNote} />
    </aside>
  );
}

interface NavNodeProps extends Pick<SidebarProps, 'current' | 'inside' | 'disabledOf' | 'labelOf' | 'onNavigate'> {
  node: SidebarNode;
  onChildren?: (node: SidebarNode, anchor: HTMLElement) => void;
}

/** Пункт меню (модуль або системна сторінка) і один рівень його дітей; глибше меню не йде. */
function NavNode({ node, current, inside: topId, disabledOf, labelOf, onNavigate, onChildren }: NavNodeProps) {
  const active = node.page.id === current;
  const inside = !active && node.page.id === topId;
  const disabled = disabledOf(node.page);
  const hasChildren = node.children.length > 0;
  return (
    <>
      <div
        className="s-item"
        data-active={active ? 'true' : undefined}
        data-sliding-target={active ? '' : undefined}
        data-inside={inside ? 'true' : undefined}
        data-disabled={disabled ? 'true' : undefined}
        title={disabled}
      >
        <button
          type="button"
          className="s-item-main"
          disabled={Boolean(disabled)}
          aria-haspopup={onChildren && hasChildren ? 'menu' : undefined}
          onClick={(e) => (onChildren && hasChildren ? onChildren(node, e.currentTarget) : onNavigate(node.page.id))}
        >
          <SymbolIcon symbol={node.page.icon.symbol} className="s-item-icon" />
          <span>{labelOf(node.page)}</span>
        </button>
      </div>
      {disabled
        ? null
        : node.children.map((child) => (
            <button key={child.id} type="button" className="s-sub" data-active={child.id === current ? 'true' : undefined} onClick={() => onNavigate(child.id)}>
              {labelOf(child)}
            </button>
          ))}
    </>
  );
}
