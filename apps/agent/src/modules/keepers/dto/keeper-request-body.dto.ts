/** Тіло `POST /api/keepers/requests` від програми (MCP-сервер MaControl, хук): сирі поля до перевірки. */
export class KeeperRequestBodyDto {
  /** Id програми: назва чи bundle id (`claude-code`, `com.mia.app`). */
  app?: unknown;
  /** Як показати власнику; без неї — `app`. */
  title?: unknown;
  /** Навіщо тримати, одним реченням. */
  reason?: unknown;
  /** Скільки тримати, хв. */
  holdMinutes?: unknown;
}
