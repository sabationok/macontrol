import type { TrafficAppLimitEntity } from '../entities/traffic-app-limit.entity';

export class ResizeTrafficAppLimitDto implements Pick<TrafficAppLimitEntity, 'id' | 'limitMb'> {
  id!: number;
  limitMb!: number;
}
