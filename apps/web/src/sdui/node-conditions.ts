import type { PowerVariant, UiNode, UiSettingChange } from '@macontrol/contracts';
import { isDisabled, isVisible, type ConditionSource } from '@macontrol/contracts/src/condition.ts';

const HIDDEN = { visible: false } as const;
const SHOWN = { visible: true, disabled: false } as const;
const SHOWN_DISABLED = { visible: true, disabled: true } as const;

export function nodeView(node: Pick<UiNode, 'visibleIf' | 'disableIf'>, source: ConditionSource): { visible: boolean; disabled?: boolean } {
  if (!isVisible(node.visibleIf, source)) return HIDDEN;
  return isDisabled(node.disableIf, source) ? SHOWN_DISABLED : SHOWN;
}

export function moduleDraft(entries: Iterable<UiSettingChange>, module: string, power: PowerVariant = 'ac') {
  const root: Record<string, unknown> = Object.create(null);
  const selected = new Map<string, UiSettingChange>();
  for (const entry of entries) {
    if (entry.module !== module || entry.target !== 'session') continue;
    if (entry.power && entry.power !== 'current' && entry.power !== power) continue;
    const path = entry.key.replace(/^draft\./, '');
    const previous = selected.get(path);
    if (!previous || entry.power === power || (!previous.power && entry.power)) selected.set(path, entry);
  }
  for (const [path, entry] of selected) {
    const keys = path.split('.');
    const leaf = keys.pop()!;
    let branch = root;
    for (const key of keys) {
      if (typeof branch[key] !== 'object' || branch[key] === null) branch[key] = Object.create(null);
      branch = branch[key] as Record<string, unknown>;
    }
    branch[leaf] = entry.value;
  }
  return root;
}
