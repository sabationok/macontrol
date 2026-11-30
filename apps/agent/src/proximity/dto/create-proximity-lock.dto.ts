import type { ProximityLockEntity } from '../entities/proximity-lock.entity';

export class CreateProximityLockDto implements Pick<ProximityLockEntity, 'lockedAt' | 'deviceName'> {
  lockedAt!: string;
  deviceName!: string | null;
}
