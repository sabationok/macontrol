// TEMP umbra-ui shim — target: @sabationok/umbra-ui AccordionRow
// TODO(cleanup): remove when the lib's `Accordion` takes a row as its head (now it is title-only).
'use client';
import { ChevronDown } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

/**
 * Рядок, що розгортається: голова (рядок з шевроном на початку) і тіло під нею.
 * Стан відкритості локальний, початок задає `expanded`.
 */
export function AccordionRow({ head, expanded = false, children }: { head: ReactNode; expanded?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(expanded);
  const bodyId = useId();
  return (
    <div className="u-accrow" data-expanded={open ? 'true' : undefined}>
      <div className="u-accrow-head">
        <button type="button" className="u-accrow-toggle" aria-expanded={open} aria-controls={bodyId} aria-label={open ? 'Згорнути' : 'Розгорнути'} onClick={() => setOpen((v) => !v)}>
          <ChevronDown className="u-accrow-chevron" aria-hidden="true" size={14} />
        </button>
        <div className="u-accrow-row">{head}</div>
      </div>
      <div id={bodyId} className="u-accrow-body" hidden={!open}>{children}</div>
    </div>
  );
}
