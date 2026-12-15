import { SetMetadata } from '@nestjs/common';

export const PROTECT = 'protect';
/** Виняток із захисту LAN-запитів: `plain` — без підпису, `encrypt` — тіло шифроване. Роут без декоратора — `sign`. */
export type ProtectMode = 'plain' | 'encrypt';
export const Protect = (mode: ProtectMode) => SetMetadata(PROTECT, mode);
