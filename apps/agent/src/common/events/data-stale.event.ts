/** Джерело даних (`<module>.<name>`) змінилось. Модуль публікує, `DataWatchService` вирішує, кому сказати. */
export class DataStaleEvent {
  static readonly type = 'data.stale';

  constructor(readonly source: string) {}
}
