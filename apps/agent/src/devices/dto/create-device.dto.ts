import type { DeviceEntity } from '../entities/device.entity';

export class CreateDeviceDto implements Pick<DeviceEntity, 'tokenHash' | 'userAgent' | 'createdAt' | 'via' | 'controlAllowedAt' | 'pairedBy' | 'externalId' | 'publicKey'> {
  tokenHash!: string;
  userAgent!: string | null;
  createdAt!: string;
  via!: DeviceEntity['via'];
  controlAllowedAt!: string | null;
  pairedBy!: DeviceEntity['pairedBy'];
  externalId!: number | null;
  label?: string | null;
  publicKey!: string | null;
}
