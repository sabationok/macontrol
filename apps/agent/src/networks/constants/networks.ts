import type { UiOption } from '@macontrol/contracts';

/** Вид мережі: дає значення за замовчуванням (хотспот — дорога). null — власник ще не позначив. */
export type NetworkKind = 'home' | 'work' | 'hotspot' | 'public' | 'other';
/** «Дорога» мережа: як каже macOS (`auto`) або власник вирішив сам. */
export type NetworkCostly = 'auto' | 'yes' | 'no';

export const NETWORK_KIND_LABEL: Record<NetworkKind, string> = {
  home: 'Домашня',
  work: 'Робоча',
  hotspot: 'Хотспот',
  public: 'Публічна',
  other: 'Інша',
};

/** Варіант «не позначена» у select-і: порожнього значення select не має. */
export const NETWORK_KIND_NONE = 'none';

export const NETWORK_KIND_OPTIONS: UiOption[] = [
  { value: NETWORK_KIND_NONE, label: 'Не позначена' },
  ...(Object.entries(NETWORK_KIND_LABEL) as [NetworkKind, string][]).map(([value, label]) => ({ value, label })),
];

export const NETWORK_COSTLY_VALUES: NetworkCostly[] = ['auto', 'yes', 'no'];
