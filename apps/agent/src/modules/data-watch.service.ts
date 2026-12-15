import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Subject, type Subscription } from 'rxjs';
import { DataStaleEvent } from '../common/events/data-stale.event';
import { ModuleEventsService } from '../common/events/module-events.service';

/** Ключ клієнта Mac-аппки (одна на сервер); клієнти Web UI мають свій id з `GET /api/ui/live?client=`. */
export const MAC_WATCH_CLIENT = 'mac';

/** Кому сказати, що джерело застаріло. */
export interface DataStaleTarget {
  client: string;
  source: string;
}

/**
 * Підписки клієнтів на джерела: клієнт сам каже `data.watch { sources }` за видимими вузлами і `data.unwatch`, коли
 * вузол сховався. Модуль публікує `DataStaleEvent` (`ModuleEventsService`), нікого не викликаючи; `stale$` віддає її
 * лише підписникам цього джерела. Значення в події немає: клієнт перезапитує сам. Опитування немає.
 */
@Injectable()
export class DataWatchService implements OnModuleInit, OnModuleDestroy {
  readonly stale$ = new Subject<DataStaleTarget>();
  private readonly _watched = new Map<string, Map<string, number>>();
  private _subscription: Subscription | null = null;

  constructor(private readonly _events: ModuleEventsService) {}

  onModuleInit() {
    this._subscription = this._events.on(DataStaleEvent).subscribe((event) => this._fan(event.source));
  }

  onModuleDestroy() {
    this._subscription?.unsubscribe();
  }

  /** Підписка на джерела (кілька вузлів одного джерела лічаться окремо). */
  watch(client: string, sources: readonly string[]): void {
    const counts = this._watched.get(client) ?? new Map<string, number>();
    for (const source of sources) counts.set(source, (counts.get(source) ?? 0) + 1);
    this._watched.set(client, counts);
  }

  unwatch(client: string, sources: readonly string[]): void {
    const counts = this._watched.get(client);
    if (!counts) return;
    for (const source of sources) {
      const left = (counts.get(source) ?? 0) - 1;
      if (left > 0) counts.set(source, left);
      else counts.delete(source);
    }
    if (counts.size === 0) this._watched.delete(client);
  }

  /** Клієнт пішов (потік закрито, сокет перепідключився): усі його підписки зникають. */
  drop(client: string): void {
    this._watched.delete(client);
  }

  private _fan(source: string) {
    for (const [client, counts] of this._watched) {
      if (counts.has(source)) this.stale$.next({ client, source });
    }
  }
}
