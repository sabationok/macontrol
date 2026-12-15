import type { AnchorHTMLAttributes } from 'react';
import type { LucideIcon } from 'lucide-react';

/**
 * TODO(cleanup): move into umbra-ui with the next lib batch.
 * @ui IconLink
 * @spec Icon-only link with IconButton styling and an accessible label.
 * @keywords icon, link, external, button
 */
type IconLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'children'> & {
  icon: LucideIcon;
  label: string;
  href: string;
};

export function IconLink({ icon: Icon, label, href, className, ...anchorProps }: IconLinkProps) {
  return (
    <a
      {...anchorProps}
      className={className ? 'u-icon-btn ' + className : 'u-icon-btn'}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={label}
      aria-label={label}
    >
      <Icon aria-hidden />
    </a>
  );
}
