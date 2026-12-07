import type { TrafficAppLimitEntity } from '../entities/traffic-app-limit.entity';

export class SaveTrafficAppLimitDto implements Pick<TrafficAppLimitEntity, 'app' | 'limitMb'> {
  app!: string;
  limitMb!: number;
}
