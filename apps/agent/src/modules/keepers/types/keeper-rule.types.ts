/** Правило програми: тримати без питань, питати щоразу чи відмовляти. */
export type KeeperRuleValue = 'allow' | 'ask' | 'deny';

/** Звідки правило: власник додав сам або воно лишилось після відповіді на запит. */
export type KeeperRuleOrigin = 'manual' | 'request';

/** Як прийшов запит: програма попросила MaControl (MCP, API) чи macOS показав новий процес, що блокує сон. */
export type KeeperRequestVia = 'app' | 'macos';

/** Чим скінчилось дозволене утримання: програма відпустила, власник забрав дозвіл, вийшов час. */
export type KeeperHoldEnd = 'released' | 'revoked' | 'expired';

/** Стан запиту для програми, що питає (`GET /api/keepers/requests/:id`). */
export type KeeperRequestStatus = 'pending' | 'allowed' | 'denied' | 'ended';
