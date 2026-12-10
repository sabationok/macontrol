import type { DevicePairBody } from '@macontrol/contracts';

/** Тіло `POST /api/devices/pair`: код із QR і, для локального сполучення, публічний ключ пристрою. */
export class PairDeviceDto implements DevicePairBody {
  code!: string;
  key?: string;
}
