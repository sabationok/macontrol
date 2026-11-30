import type { LoginFailureEntity } from '../entities/login-failure.entity';

export class CreateLoginFailureDto implements Pick<LoginFailureEntity, 'deviceId' | 'failedAt'> {
  deviceId!: number;
  failedAt!: string;
}
