import { dataKey, type DataQuery } from './node-data';

/** Як клієнт говорить із джерелами даних сервера (`GET /api/ui/data/:source`, `POST /api/ui/live/watch|unwatch`). */
export interface DataTransport {
  /** Значення джерела; `null` — `304`, у клієнта вже те саме. */
  fetch(source: string, query: DataQuery, tag: string | null): Promise<{ tag: string | null; value: unknown } | null>;
  watch(sources: string[]): Promise<void>;
  unwatch(sources: string[]): Promise<void>;
}

/** Що бачить вузол: значення (`undefined` — ще немає), «іде запит», помилка. */
export interface DataSnapshot {
  value: unknown;
  loading: boolean;
  error: string | null;
}

interface Entry {
  source: string;
  query: DataQuery;
  tag: string | null;
  snapshot: DataSnapshot;
  listeners: Set<() => void>;
  /** Запит у польоті; `stale` посеред нього ставить `again`, і після відповіді запит іде ще раз. */
  inflight: boolean;
  again: boolean;
}

/** Не більше джерел за один `watch` / `unwatch` (ліміт сервера). */
const WATCH_BATCH = 64;

/**
 * Дані вузлів за запитом (скіл `sdui`, «Data on demand»): значення тримається за ключем `source?query`, джерела
 * рахуються за підписниками й летять на сервер пачками (`watch` при першому, `unwatch` при останньому), на
 * `data.stale` джерела вузли перезапитують його з `If-None-Match`. Без таймерів: оновлює лише подія каналу.
 */
export class DataSources {
  private readonly _entries = new Map<string, Entry>();
  private readonly _sources = new Map<string, number>();
  private readonly _toWatch = new Set<string>();
  private readonly _toUnwatch = new Set<string>();
  private _flushing = false;

  constructor(private readonly _transport: DataTransport) {}

  /** Підписка вузла на запит. Перший підписник запускає запит і `watch` джерела. */
  subscribe(source: string, query: DataQuery, listener: () => void): () => void {
    const key = dataKey(source, query);
    let entry = this._entries.get(key);
    if (!entry) {
      entry = { source, query, tag: null, snapshot: { value: undefined, loading: true, error: null }, listeners: new Set(), inflight: false, again: false };
      this._entries.set(key, entry);
    }
    entry.listeners.add(listener);
    const count = (this._sources.get(source) ?? 0) + 1;
    this._sources.set(source, count);
    if (count === 1) this._queue(source, true);
    if (entry.listeners.size === 1) void this._load(entry);
    return () => {
      const current = this._entries.get(key);
      current?.listeners.delete(listener);
      if (current && current.listeners.size === 0) this._entries.delete(key);
      const left = (this._sources.get(source) ?? 1) - 1;
      if (left <= 0) {
        this._sources.delete(source);
        this._queue(source, false);
      } else this._sources.set(source, left);
    };
  }

  snapshot(source: string, query: DataQuery): DataSnapshot | undefined {
    return this._entries.get(dataKey(source, query))?.snapshot;
  }

  /** `data.stale`: джерело змінилось, кожен його запит читається ще раз. */
  stale(source: string): void {
    for (const entry of this._entries.values()) if (entry.source === source) void this._load(entry);
  }

  /** Канал підключився наново: підписки й значення могли розійтися з сервером, тож усе йде ще раз. */
  resync(): void {
    const sources = [...this._sources.keys()];
    for (let i = 0; i < sources.length; i += WATCH_BATCH) void this._transport.watch(sources.slice(i, i + WATCH_BATCH)).catch(() => undefined);
    for (const entry of this._entries.values()) void this._load(entry);
  }

  private _queue(source: string, watch: boolean) {
    (watch ? this._toUnwatch : this._toWatch).delete(source);
    (watch ? this._toWatch : this._toUnwatch).add(source);
    if (this._flushing) return;
    this._flushing = true;
    queueMicrotask(() => {
      this._flushing = false;
      this._send(this._toWatch, (sources) => this._transport.watch(sources));
      this._send(this._toUnwatch, (sources) => this._transport.unwatch(sources));
    });
  }

  private _send(set: Set<string>, call: (sources: string[]) => Promise<void>) {
    const all = [...set];
    set.clear();
    for (let i = 0; i < all.length; i += WATCH_BATCH) void call(all.slice(i, i + WATCH_BATCH)).catch(() => undefined);
  }

  private async _load(entry: Entry): Promise<void> {
    if (entry.inflight) {
      entry.again = true;
      return;
    }
    entry.inflight = true;
    try {
      const reply = await this._transport.fetch(entry.source, entry.query, entry.tag);
      if (reply) {
        entry.tag = reply.tag;
        this._set(entry, { value: reply.value, loading: false, error: null });
      } else if (entry.snapshot.loading || entry.snapshot.error) this._set(entry, { ...entry.snapshot, loading: false, error: null });
    } catch (error) {
      this._set(entry, { ...entry.snapshot, loading: false, error: error instanceof Error ? error.message : 'Дані недоступні' });
    } finally {
      entry.inflight = false;
      if (entry.again && this._entries.get(dataKey(entry.source, entry.query)) === entry) {
        entry.again = false;
        void this._load(entry);
      }
    }
  }

  private _set(entry: Entry, snapshot: DataSnapshot) {
    entry.snapshot = snapshot;
    entry.listeners.forEach((listener) => listener());
  }
}
