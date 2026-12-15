'use client';
import type { ReactNode } from 'react';

export interface MasterDetailRow {
  id: string;
  label: string;
  hint?: string;
  value?: string;
  chip?: string;
  danger?: boolean;
}

/** Список зліва, деталі вибраного справа; на вузькому екрані деталі під списком. Вибір — стан того, хто малює. */
export function MasterDetail({
  rows,
  selected,
  onSelect,
  detail,
  empty,
  detailEmpty,
}: {
  rows: MasterDetailRow[];
  selected: string | null;
  onSelect: (id: string) => void;
  detail: ReactNode;
  empty: string;
  detailEmpty: string;
}) {
  return (
    <div className="u-md">
      <div className="u-md-body">
        <div className="u-md-list" role="listbox">
          {rows.length === 0 ? <p className="u-json-empty">{empty}</p> : null}
          {rows.map((row) => (
            <button key={row.id} type="button" role="option" aria-selected={row.id === selected} className="u-md-row" data-danger={row.danger || undefined} onClick={() => onSelect(row.id)}>
              <span className="u-md-label">{row.label}</span>
              {row.chip ? <span className="u-md-chip">{row.chip}</span> : null}
              {row.value ? <span className="u-md-value">{row.value}</span> : null}
              {row.hint ? <span className="u-md-hint">{row.hint}</span> : null}
            </button>
          ))}
        </div>
        <div className="u-md-detail">{selected ? detail : <p className="u-json-empty">{detailEmpty}</p>}</div>
      </div>
    </div>
  );
}
