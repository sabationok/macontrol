import type { DeviceEntity } from '../entities/device.entity';

export class CreateDeviceDto implements Pick<DeviceEntity, 'tokenHash' | 'userAgent' | 'createdAt' | 'via' | 'publicKey'> {
  tokenHash!: string;
  userAgent!: string | null;
  createdAt!: string;
  via!: DeviceEntity['via'];
  publicKey!: string | null;
}
