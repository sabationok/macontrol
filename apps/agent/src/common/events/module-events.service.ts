import { Injectable } from '@nestjs/common';
import { filter, map, Subject, type Observable } from 'rxjs';
import type { ModuleNotifyEvent } from './module-notify.event';

/** Подія модуля: клас з `static type` і своїм вмістом. */
interface ModuleEventClass<T> {
  readonly type: string;
  new (...args: never[]): T;
}

@Injectable()
export class ModuleEventsService {
  private readonly notify$ = new Subject<ModuleNotifyEvent>();
  readonly notifications$ = this.notify$.asObservable();
  private readonly events$ = new Subject<{ type: string; event: unknown }>();

  notify(event: ModuleNotifyEvent): void {
    this.notify$.next(event);
  }

  /** Подія без адресата: хто підписаний, той і діє. */
  publish(type: string, event: object): void {
    this.events$.next({ type, event });
  }

  on<T>(eventClass: ModuleEventClass<T>): Observable<T> {
    return this.events$.pipe(
      filter((item) => item.type === eventClass.type),
      map((item) => item.event as T),
    );
  }
}
