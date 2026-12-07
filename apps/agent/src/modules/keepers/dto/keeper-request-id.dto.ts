import type { KeeperRequestEntity } from '../entities/keeper-request.entity';

export class KeeperRequestIdDto implements Pick<KeeperRequestEntity, 'id'> {
  id!: number;
}
