// TEMP umbra-ui shim — target: @sabationok/umbra-ui
'use client';

import { Header } from '@sabationok/umbra-ui';
import { ChevronLeft } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

export interface DrillListItem {
  id: string;
  title: string;
  subtitle?: string;
  end?: ReactNode;
  children: ReactNode;
}

/**
 * @ui DrillList
 * @spec docs/telegram-sections-spec.md#lib-drilllist
 * @keywords list, drill-down, detail, back
 */
export function DrillList({ items, open }: { items: DrillListItem[]; open?: string }) {
  const [selectedId, setSelectedId] = useState(open);
  const [expanded, setExpanded] = useState(open !== undefined);
  const item = expanded ? items.find(({ id }) => id === selectedId) : undefined;
  const activeId = item?.id;
  const focusOnNavigate = useRef(false);
  const backButton = useRef<HTMLButtonElement>(null);
  const returnButton = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (!focusOnNavigate.current) return;
    focusOnNavigate.current = false;
    (activeId !== undefined ? backButton : returnButton).current?.focus();
  }, [activeId]);

  if (item) {
    return (
      <div key={item.id}>
        <Header className="u-row" start={
          <div className="u-head">
            <button
              ref={backButton}
              type="button"
              className="u-icon-btn"
              aria-label="Назад"
              onClick={() => {
                focusOnNavigate.current = true;
                setExpanded(false);
              }}
            >
              <ChevronLeft aria-hidden="true" />
            </button>
            <h3 className="u-row-label">{item.title}</h3>
          </div>
        } />
        {item.children}
      </div>
    );
  }

  return (
    <div>
      {items.map(({ id, title, subtitle, end }) => (
        <button
          key={id}
          ref={id === selectedId ? returnButton : undefined}
          type="button"
          className="u-md-row"
          onClick={() => {
            focusOnNavigate.current = true;
            setSelectedId(id);
            setExpanded(true);
          }}
        >
          <span className="u-md-label">{title}</span>
          {end != null ? <span className="u-md-value">{end}</span> : null}
          {subtitle ? <span className="u-md-hint">{subtitle}</span> : null}
        </button>
      ))}
    </div>
  );
}
