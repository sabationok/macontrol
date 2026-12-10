import type { UiOption } from '@macontrol/contracts';

/** Вид мережі: дає вартість за замовчуванням (`NETWORK_KIND_COST`). null — власник ще не позначив. */
export type NetworkKind = 'home' | 'work' | 'hotspot' | 'public' | 'other';
/** Вартість мережі: рівень, який вибрав власник, або `auto` — за видом мережі. macOS її не задає, лише підказує. */
export type NetworkCost = 'auto' | NetworkCostLevel;
export type NetworkCostLevel = 'low' | 'medium' | 'high';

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

export const NETWORK_COST_LABEL: Record<NetworkCostLevel, string> = {
  low: 'Низька',
  medium: 'Середня',
  high: 'Висока',
};

/** Вартість за видом (owner, 2026-12-08): дім і робота — низька, публічна (ліміти на заправках) — середня, хотспот — висока. */
export const NETWORK_KIND_COST: Record<NetworkKind, NetworkCostLevel | null> = {
  home: 'low',
  work: 'low',
  public: 'medium',
  hotspot: 'high',
  other: null,
};

export const NETWORK_COST_AUTO = 'auto';

export const NETWORK_COST_OPTIONS: UiOption[] = [
  { value: NETWORK_COST_AUTO, label: 'За видом' },
  ...(Object.entries(NETWORK_COST_LABEL) as [NetworkCostLevel, string][]).map(([value, label]) => ({ value, label })),
];

export const NETWORK_COST_VALUES: NetworkCost[] = [NETWORK_COST_AUTO, 'low', 'medium', 'high'];

/** Платна мережа: середня й висока йдуть під ліміт, економ-режим і в «платний» трафік; низька і не вказана — ні. */
export function isPaidCost(level: NetworkCostLevel | null): boolean {
  return level === 'medium' || level === 'high';
}

/** MAC роутера на екрані: середина схована (`a4:2b:b0:••:••:1c`) — сторінки видно і з вебу. */
export function maskRouterMac(mac: string): string {
  const parts = mac.split(':');
  return parts.length === 6 ? [...parts.slice(0, 3), '••', '••', parts[5]].join(':') : mac;
}
