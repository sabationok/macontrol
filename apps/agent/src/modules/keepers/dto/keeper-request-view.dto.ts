import type { KeeperRequestStatus } from '../types/keeper-rule.types';

/** Відповідь програмі, що питає: стан її запиту і до коли тримаємо. */
export class KeeperRequestViewDto {
  id!: number;
  status!: KeeperRequestStatus;
  holdUntil!: string | null;
  /** Лише у відповіді на створення: з ним програма питає стан і відпускає Mac (`x-keeper-token`). */
  token?: string;
}
