'use client';
import { moduleDraft } from './node-conditions';
import type { PowerVariant, UiSettingChange, UiSettingTarget } from '@macontrol/contracts';
import { useSyncExternalStore } from 'react';

/**
 * Чернетка сесії (owner, 2026-12-10): рядки з `target: 'session'` (тривалість над «Старт», розширені налаштування) до
 * старту не пишуть на сервер і не мають лоадера. Вибір живе тут; кнопка з `draft` («Старт», «Продовжити») забирає
 * чернетку свого модуля й шле її як `UiEvent.value`. Одна на вкладку: та сама для сторінки й діалогу.
 */
type Value = UiSettingChange['value'];

const draft = new Map<string, UiSettingChange>();
const listeners = new Set<() => void>();
let version = 0;

const keyOf = (target: UiSettingTarget) => `${target.module}\u0000${target.key}\u0000${target.power ?? ''}`;
const emit = () => {
  version += 1;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export { subscribe as subscribeSessionDraft };

export function readSessionDraft(module: string, power?: PowerVariant) {
  return moduleDraft(draft.values(), module, power);
}

/** Чи пише рядок у чернетку сесії, а не на сервер. */
export function isSessionTarget(target: UiSettingTarget | undefined): target is UiSettingTarget & { target: 'session' } {
  return target?.target === 'session';
}

export function setSessionDraft(target: UiSettingTarget, value: Value): void {
  draft.set(keyOf(target), { module: target.module, key: target.key, value, target: 'session', ...(target.power ? { power: target.power } : {}) });
  emit();
}

/** Чернетка модуля для `UiEvent.value`; після виклику її немає (значення далі показує стейт сервера). */
export function takeSessionDraft(module: string): UiSettingChange[] | undefined {
  const taken = [...draft.entries()].filter(([, change]) => change.module === module);
  if (!taken.length) return undefined;
  taken.forEach(([key]) => draft.delete(key));
  emit();
  return taken.map(([, change]) => change);
}

/** Дія не пройшла: чернетка повертається, вибір на екрані не зникає. Новіший вибір того ж рядка лишається. */
export function restoreSessionDraft(changes: UiSettingChange[]): void {
  changes.forEach((change) => {
    const key = keyOf(change);
    if (!draft.has(key)) draft.set(key, change);
  });
  emit();
}

/** Значення рядка: вибір з чернетки, а без нього — те, що дав сервер. */
export function useSessionDraft<T extends Value>(target: UiSettingTarget | undefined, server: T): T {
  useSyncExternalStore(subscribe, () => version, () => 0);
  if (!isSessionTarget(target)) return server;
  const value = draft.get(keyOf(target))?.value;
  return value === undefined || typeof value !== typeof server ? server : (value as T);
}

/** Лише вибір з чернетки (без запасного значення сервера): `undefined`, поки рядок не чіпали. */
export function useSessionDraftValue(target: UiSettingTarget | undefined): Value | undefined {
  useSyncExternalStore(subscribe, () => version, () => 0);
  return isSessionTarget(target) ? draft.get(keyOf(target))?.value : undefined;
}

/** The whole draft as it is now: a modal takes it on open, «Скасувати» puts it back. */
export function snapshotSessionDraft(): ReadonlyMap<string, UiSettingChange> {
  return new Map(draft);
}

/** «Скасувати» in a modal: the draft goes back to the snapshot, every choice made since it opened is dropped. */
export function resetSessionDraft(snapshot: ReadonlyMap<string, UiSettingChange>): void {
  draft.clear();
  snapshot.forEach((change, key) => draft.set(key, change));
  emit();
}

/** Whether the draft differs from a snapshot (a modal's unsaved changes); re-renders on every draft change. */
export function useSessionDraftChanged(snapshot: ReadonlyMap<string, UiSettingChange>): boolean {
  useSyncExternalStore(subscribe, () => version, () => 0);
  if (snapshot.size !== draft.size) return true;
  for (const [key, change] of draft) if (snapshot.get(key)?.value !== change.value) return true;
  return false;
}
