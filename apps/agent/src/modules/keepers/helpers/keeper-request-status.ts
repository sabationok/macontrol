import type { KeeperRequestEntity } from '../entities/keeper-request.entity';
import type { KeeperRequestStatus } from '../types/keeper-rule.types';

export function keeperRequestStatus(request: KeeperRequestEntity): KeeperRequestStatus {
  if (request.endedAt) return 'ended';
  if (request.allowedAt) return 'allowed';
  if (request.deniedAt) return 'denied';
  return 'pending';
}
