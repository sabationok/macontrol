import { toneStyle } from '@sabationok/umbra-ui';
import type { UiIcon } from '@macontrol/contracts';
import { CircleX, Info, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { findSymbolIcon } from '@/lib/icons';

const appearances = {
  info: { color: 'accent', icon: Info },
  accent: { color: 'accent', icon: Info },
  warn: { color: 'yellow', icon: TriangleAlert },
  error: { color: 'red', icon: CircleX },
} as const;

interface NoticeProps {
  tone: keyof typeof appearances;
  icon?: UiIcon;
  title?: string;
  text: string;
  sticky?: 'top' | 'bottom';
  children?: ReactNode;
}

/** @ui Notice @spec Page and inline feedback @keywords notice, banner, warning */
export function Notice({ tone, icon, title, text, sticky, children }: NoticeProps) {
  const appearance = appearances[tone] ?? appearances.info;
  const Icon = icon ? (findSymbolIcon(icon.symbol) ?? Info) : appearance.icon;
  return (
    <div className="u-notice" data-sticky={sticky} style={toneStyle(appearance.color)}>
      <Icon />
      <div className="u-notice-body">
        {title ? <b>{title}</b> : null}
        <span>{text}</span>
      </div>
      {children}
    </div>
  );
}
