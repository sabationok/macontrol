'use client';
import { applyStatePatch, isSetOp, mergeItem } from '@macontrol/contracts';
import type { AppState, LiveMessage, StatePatchOp, UiLayoutUpdated, UiNotify } from '@macontrol/contracts';
import { createContext, useContext, useSyncExternalStore } from 'react';

/**
 * Копія AppState клієнта (скіл `sdui` «Client store»): поза React, `subscribe` / `getSnapshot`. Патчі зберігають
 * посилання незмінених гілок. Сервер — єдиний власник: сюди пишуть лише повідомлення з каналу.
 */
export class AppStateStore {
  private _state: AppState | undefined;
  private _rev = 0;
  private readonly _listeners = new Set<() => void>();
  private readonly _notify = new Set<(notify: UiNotify) => void>();
  private readonly _layout = new Set<(updated: UiLayoutUpdated) => void>();
  private readonly _liveListeners = new Set<() => void>();
  private _live = false;
  /**
   * Індекс свіжих полів списків: шлях списку → `id` → поля з `item.set`, що прийшли після того, як список узято
   * цілим (owner, 2026-12-09). Список зі стейту вже має їх у собі; список, узятий окремим запитом (`source`),
   * зливається з індексом при малюванні. Новий масив цілком (`set` на шлях чи вище) скидає індекс шляху.
   */
  private readonly _fresh = new Map<string, Map<string, Record<string, unknown>>>();
  private readonly _freshEmpty = new Map<string, Record<string, unknown>>();

  readonly subscribe = (listener: () => void) => {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  };

  readonly getSnapshot = (): AppState | undefined => this._state;

  /** Тости сервера з того самого каналу. */
  onNotify(listener: (notify: UiNotify) => void) {
    this._notify.add(listener);
    return () => this._notify.delete(listener);
  }

  /** «Є новіша сторінка» з того самого каналу (`pageId: ''` — індекс роутів). */
  onLayoutUpdated(listener: (updated: UiLayoutUpdated) => void) {
    this._layout.add(listener);
    return () => {
      this._layout.delete(listener);
    };
  }

  /** Чи живий канал зараз підключений (прийшов `state.full`): поки так, сторінки не опитуються. */
  readonly subscribeLive = (listener: () => void) => {
    this._liveListeners.add(listener);
    return () => this._liveListeners.delete(listener);
  };

  readonly getLive = (): boolean => this._live;

  /** Канал обірвався: клієнт знову опитує індекс, щоб побачити, що сервер недоступний. */
  down() {
    this._setLive(false);
  }

  private _setLive(live: boolean) {
    if (live === this._live) return;
    this._live = live;
    this._liveListeners.forEach((listener) => listener());
  }

  /** Повідомлення каналу. `false` — пропуск `rev` (або патч до повного): канал має взяти повний стейт ще раз. */
  apply(message: LiveMessage): boolean {
    switch (message.type) {
      case 'state.full':
        this._rev = message.rev;
        this._fresh.clear();
        this._set(message.state);
        this._setLive(true);
        return true;
      case 'state.patch':
        if (!this._state || message.rev !== this._rev + 1) return false;
        this._rev = message.rev;
        if (message.ops.length === 0) return true;
        this._index(message.ops);
        this._set(applyStatePatch(this._state, message.ops));
        return true;
      case 'notify':
        this._notify.forEach((listener) => listener(message.notify));
        return true;
      case 'layout.updated':
        this._layout.forEach((listener) => listener(message.updated));
        return true;
    }
  }

  /** Свіжі поля списку за шляхом; та сама Map, поки список не змінився. */
  readonly fresh = (path: string): ReadonlyMap<string, Record<string, unknown>> => this._fresh.get(path) ?? this._freshEmpty;

  /** Скидає список з нуля: після нового запиту `source` (інше сортування, фільтр, сторінка). */
  clearFresh(path: string) {
    if (this._fresh.delete(path)) this._listeners.forEach((listener) => listener());
  }

  private _index(ops: readonly StatePatchOp[]) {
    for (const op of ops) {
      if (isSetOp(op)) {
        for (const path of [...this._fresh.keys()]) if (path === op.path || path.startsWith(`${op.path}.`)) this._fresh.delete(path);
        continue;
      }
      // Нова Map на кожну зміну: підписник за `fresh(path)` бачить нове посилання.
      const index = new Map(this._fresh.get(op.path));
      if (op.op === 'item.set') index.set(op.id, mergeItem(index.get(op.id) ?? {}, op.set));
      else if (op.op === 'item.remove') index.delete(op.id);
      else index.delete(op.item.id);
      this._fresh.set(op.path, index);
    }
  }

  private _set(state: AppState) {
    this._state = state;
    this._listeners.forEach((listener) => listener());
  }
}

const StoreContext = createContext<AppStateStore | null>(null);
export const AppStateProvider = StoreContext.Provider;

const NO_STORE = { subscribe: () => () => undefined, getSnapshot: () => undefined };

/**
 * Точкова підписка: компонент перемальовується лише коли змінилось те, що повертає `select` (порівняння `Object.is`).
 * `select` має віддавати примітив або гілку стейту як є: патч лишає посилання незмінених гілок, тож нова гілка —
 * це справжня зміна. Новий обʼєкт із селектора давав би перемальовування на кожен патч. Без провайдера або до
 * першого `state.full` стейт — `undefined`.
 */
export function useStateSelector<T>(select: (state: AppState | undefined) => T): T {
  const store = useContext(StoreContext) ?? NO_STORE;
  const read = () => select(store.getSnapshot());
  return useSyncExternalStore(store.subscribe, read, () => select(undefined));
}

const NO_FRESH: ReadonlyMap<string, Record<string, unknown>> = new Map();

/** Свіжі поля списку `path` з патчів (`item.set`), для злиття з записами, узятими окремим запитом. */
export function useFreshIndex(path: string | undefined): ReadonlyMap<string, Record<string, unknown>> {
  const store = useContext(StoreContext);
  return useSyncExternalStore(
    store?.subscribe ?? NO_STORE.subscribe,
    () => (store && path ? store.fresh(path) : NO_FRESH),
    () => NO_FRESH,
  );
}

export function useAppStateStore(): AppStateStore | null {
  return useContext(StoreContext);
}
