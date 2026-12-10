import type { DevicePairingMode } from '@macontrol/contracts';
import { FindManyQueryBase } from '@my-nestjs-kit/sqlite';

export class FindManyDevicesQuery extends FindManyQueryBase {
  via?: DevicePairingMode;
}
