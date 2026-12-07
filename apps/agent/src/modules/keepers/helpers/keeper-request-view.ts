import type { KeeperRequestViewDto } from '../dto/keeper-request-view.dto';
import type { KeeperRequestEntity } from '../entities/keeper-request.entity';
import { keeperRequestStatus } from './keeper-request-status';

export function keeperRequestView(request: KeeperRequestEntity): KeeperRequestViewDto {
  return { id: request.id, status: keeperRequestStatus(request), holdUntil: request.allowedAt && !request.endedAt ? request.holdUntil : null };
}
