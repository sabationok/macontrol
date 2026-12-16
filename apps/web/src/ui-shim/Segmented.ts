import { ButtonGroup, Select } from '@sabationok/umbra-ui';
import { createElement } from 'react';

interface SegmentedProps {
  value: string;
  options: { value: string; label: string }[];
  marked?: string;
  width?: 'fill';
  onChange: (value: string) => void;
}

/** @ui Segmented
 * @spec До п’яти значень — кнопки. Довший список показує поточний вибір у Select.
 * @keywords segmented, tabs, select, перемикач
 */
export function Segmented({ value, options, onChange, marked, width }: SegmentedProps) {
  if (options.length > 5) {
    const current = options.find((option) => option.value === value) ?? options[0]!;
    return createElement(Select, { label: current.label, value: current.value, options, onChange });
  }
  return createElement(ButtonGroup, { value, options, onChange, marked, width });
}

/** Заголовок перемикача лишається на тому самому місці і для довгого списку. */
export function TabsHeader({ page, sticky, ...props }: SegmentedProps & { page?: boolean; sticky?: boolean }) {
  const control = createElement(Segmented, { ...props, width: page ? undefined : 'fill' });
  return page
    ? createElement('div', { className: 'u-page-tabs', 'data-sticky': sticky ? 'true' : undefined }, control)
    : createElement('div', { className: 'u-tabs-node-head', style: { position: sticky ? 'sticky' : undefined } }, control);
}
