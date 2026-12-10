// TODO(cleanup): move the `action` slot into umbra-ui's EmptyState with the next lib batch, then import it from
// '@sabationok/umbra-ui' and delete this file.
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { EmptyState as LibEmptyState } from '@sabationok/umbra-ui';

/** Empty or not loaded block: icon, text and, optionally, one action under them («Перезавантажити»). */
export function EmptyState({ text, icon, action }: { text: string; icon?: LucideIcon; action?: ReactNode }) {
  if (!action) return <LibEmptyState text={text} icon={icon} />;
  return (
    <div className="u-empty-with-action">
      <LibEmptyState text={text} icon={icon} />
      {action}
    </div>
  );
}
