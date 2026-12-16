'use client';
// TODO(cleanup): move to umbra-ui as a JsonViewer mode; then delete the shim.
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';

/**
 * @ui JsonColumns
 * @spec value + dot `path` (start selection) + onPathChange; keeps the selection as an array of keys inside, so keys with
 *       dots (`debug.pages`) work. Column per container level, last wider column shows a leaf value. Phone: last column only
 *       with a back row. Controlled by path from the block's search; does not own search, menu or full screen.
 * @keywords json, columns, finder, miller columns, drill, viewer
 */
export interface JsonColumnsProps {
  value: unknown;
  path: string;
  onPathChange: (path: string) => void;
  textScale: number;
  labels: Record<string, never> | { empty?: string };
}

type Entry = { key: string; value: unknown };

const COLUMN_WIDTH = 220;
const DETAIL_WIDTH = 360;
const PHONE_QUERY = '(max-width: 640px)';

function isContainer(value: unknown): value is object {
  return value !== null && typeof value === 'object';
}

function entriesOf(value: unknown): Entry[] {
  if (Array.isArray(value)) return value.map((item, index) => ({ key: String(index), value: item }));
  if (isContainer(value)) return Object.entries(value).map(([key, item]) => ({ key, value: item }));
  return [];
}

function child(value: unknown, key: string): unknown {
  return isContainer(value) && Object.prototype.hasOwnProperty.call(value, key) ? (value as Record<string, unknown>)[key] : undefined;
}

/** Dot path → keys; a key may itself contain dots, so the longest existing prefix wins at each step. */
function keysFromPath(value: unknown, path: string): string[] {
  const parts = path.split('.').filter(Boolean);
  const keys: string[] = [];
  let node = value;
  let index = 0;
  while (index < parts.length && isContainer(node)) {
    let found = false;
    for (let end = parts.length; end > index; end -= 1) {
      const key = parts.slice(index, end).join('.');
      if (Object.prototype.hasOwnProperty.call(node, key)) {
        keys.push(key);
        node = child(node, key);
        index = end;
        found = true;
        break;
      }
    }
    if (!found) break;
  }
  return keys;
}

function hint(value: unknown): string {
  if (Array.isArray(value)) return `[${value.length}]`;
  if (isContainer(value)) return `{${Object.keys(value).length}}`;
  const text = typeof value === 'string' ? `"${value}"` : String(value);
  return text.length > 24 ? `${text.slice(0, 23)}…` : text;
}

function usePhone(): boolean {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const media = window.matchMedia(PHONE_QUERY);
    const update = () => setPhone(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return phone;
}

export function JsonColumns({ value, path, onPathChange, textScale }: JsonColumnsProps) {
  const [keys, setKeys] = useState<string[]>(() => keysFromPath(value, path));
  const strip = useRef<HTMLDivElement>(null);
  const focusColumn = useRef<number | null>(null);
  const phone = usePhone();

  // The block's search sets the selection; the selection's own path comes back as the same string and is skipped.
  useEffect(() => {
    setKeys((current) => (current.join('.') === path.trim() ? current : keysFromPath(value, path.trim())));
  }, [path, value]);

  const select = (next: string[], focus: number | null = null) => {
    focusColumn.current = focus;
    setKeys(next);
    onPathChange(next.join('.'));
  };

  // Column i holds the entries of the node reached by keys[0..i); the selected row of column i is keys[i].
  const nodes: unknown[] = [value];
  for (const key of keys) nodes.push(child(nodes[nodes.length - 1], key));
  const last = nodes[nodes.length - 1];
  const leaf = keys.length > 0 && !isContainer(last);
  const columnCount = leaf ? keys.length : keys.length + 1;

  useLayoutEffect(() => {
    const host = strip.current;
    if (host) host.scrollLeft = host.scrollWidth;
    if (focusColumn.current !== null) {
      host?.querySelector<HTMLElement>(`[data-col="${focusColumn.current}"] [data-active]`)?.focus();
      focusColumn.current = null;
    }
  }, [keys, phone]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>, column: number, rows: Entry[], index: number) => {
    const move = (nextIndex: number) => {
      const next = rows[nextIndex];
      if (next) select([...keys.slice(0, column), next.key], column);
    };
    if (event.key === 'ArrowDown') move(index + 1);
    else if (event.key === 'ArrowUp') move(index - 1);
    else if (event.key === 'ArrowRight') {
      const first = entriesOf(rows[index]?.value)[0];
      if (first) select([...keys.slice(0, column), rows[index]!.key, first.key], column + 1);
    } else if (event.key === 'ArrowLeft') {
      if (column > 0) select(keys.slice(0, column), column - 1);
    } else return;
    event.preventDefault();
  };

  const scale = textScale / 100;
  const renderColumn = (column: number) => {
    const rows = entriesOf(nodes[column]);
    return (
      <div key={column} className="u-jc-col" data-col={column} role="listbox" style={{ width: COLUMN_WIDTH * scale }}>
        {phone && column > 0 ? (
          <button type="button" className="u-jc-back" onClick={() => select(keys.slice(0, column - 1), column - 1)}>
            <ChevronLeft aria-hidden="true" />
            <span className="u-jc-key">{keys[column - 1]}</span>
          </button>
        ) : null}
        {rows.map((row, index) => {
          const active = keys[column] === row.key;
          return (
            <button
              key={row.key}
              type="button"
              role="option"
              aria-selected={active}
              className="u-jc-row"
              data-active={active ? '' : undefined}
              tabIndex={active || (keys[column] === undefined && index === 0) ? 0 : -1}
              onClick={() => select([...keys.slice(0, column), row.key])}
              onKeyDown={(event) => onKeyDown(event, column, rows, index)}
            >
              <span className="u-jc-key">{row.key}</span>
              <span className="u-jc-hint">{hint(row.value)}</span>
              {isContainer(row.value) ? <ChevronRight className="u-jc-chevron" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>
    );
  };

  const detail = leaf ? (
    <div key="detail" className="u-jc-col u-jc-detail" style={{ width: DETAIL_WIDTH * scale }}>
      {phone ? (
        <button type="button" className="u-jc-back" onClick={() => select(keys.slice(0, -1), keys.length - 1)}>
          <ChevronLeft aria-hidden="true" />
          <span className="u-jc-key">{keys[keys.length - 2] ?? ''}</span>
        </button>
      ) : null}
      <pre className="u-jc-value">{JSON.stringify(last, null, 2)}</pre>
    </div>
  ) : null;

  const indexes = Array.from({ length: columnCount }, (_, i) => i);
  // Phone: only the last column (the detail when a leaf is selected), with a back row.
  const columns = phone ? (leaf ? [] : indexes.slice(-1)) : indexes;
  return (
    <div ref={strip} className="u-jc" data-phone={phone ? '' : undefined} style={{ fontSize: `${textScale}%` }}>
      {columns.map(renderColumn)}
      {detail}
    </div>
  );
}
