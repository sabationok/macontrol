import type { DevicePairingMode } from '@macontrol/contracts';
import { FindManyQueryBase } from '@my-nestjs-kit/sqlite';

import type { DeviceEntity } from '../entities/device.entity';

export class FindManyDevicesQuery extends FindManyQueryBase {
  pairedBy?: DeviceEntity['pairedBy'];
  externalId?: number;
  via?: DevicePairingMode;
}
