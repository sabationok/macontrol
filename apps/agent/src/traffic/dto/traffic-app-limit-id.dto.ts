import type { TrafficAppLimitEntity } from '../entities/traffic-app-limit.entity';

export class TrafficAppLimitIdDto implements Pick<TrafficAppLimitEntity, 'id'> {
  id!: number;
}
