// TODO(cleanup): move to umbra-ui (Item badges) with the next lib batch, then import it from '@sabationok/umbra-ui' and delete this file.
'use client';
import { Badge } from '@sabationok/umbra-ui';
import type { UiStatusBadge } from '@macontrol/contracts';

/** Значки рядка `item` праворуч, поруч в одному рядку, цифри рівні (tabular); у порядку масиву. */
export function ItemBadges({ badges }: { badges: UiStatusBadge[] }) {
  if (badges.length === 0) return null;
  return (
    <span className="u-item-badges">
      {badges.map((badge, index) => (
        <Badge key={`${index}:${badge.label}`} label={badge.label} tone={badge.tone} pulse={badge.pulse} />
      ))}
    </span>
  );
}
