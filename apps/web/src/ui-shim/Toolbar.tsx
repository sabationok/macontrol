// TODO(cleanup): move to umbra-ui (Toolbar) with the next lib batch, then import it from '@sabationok/umbra-ui' and delete this file.
import type { ReactNode } from 'react';

/** Toolbar above a list: segments, a dropdown, a search field in one wrapping row. */
export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="u-toolbar">{children}</div>;
}
