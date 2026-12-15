import type { UiDataQuery, UiScope } from '@macontrol/contracts';

/**
 * Джерело даних модуля (`UiDataSpec.source` = `<module>.<name>`). Лише декларація: реєстр (`DataRegistryService`)
 * збирає їх з маніфестів, модуль нікуди себе не реєструє. `build` рахує значення за запитом клієнта.
 */
export interface ModuleDataSource {
  /** Назва в межах модуля, без крапок змістом не повторює модуль: `app`, `top`, `group`. */
  name: string;
  /** Кому віддавати: `local` — Web UI, `mac` — Mac-аппка, `all` — обом. */
  scope: UiScope;
  build(query: UiDataQuery): unknown | Promise<unknown>;
}
