import type { DevicePairingMode } from '@macontrol/contracts';

/** Запит на сполучення: код із QR, хто питає і, для локального шляху, ключ пристрою. */
export class PairingRequestDto {
  code!: string;
  userAgent!: string | null;
  via!: DevicePairingMode;
  /** Публічний Ed25519-ключ пристрою (лише локальне сполучення): ним пристрій далі підписує канал. */
  publicKey!: string | null;
}
