import { SetMetadata } from '@nestjs/common';

export const VIEW_ALLOWED = 'viewAllowed';
/**
 * Запис, який пристрій без «Керування» (лише перегляд) може робити: вхід, продовження і вихід із вебсесії. Усе інше
 * записне для такого пристрою — 403 `DEVICE_VIEW_ONLY` (`ControlGuard`).
 */
export const ViewAllowed = () => SetMetadata(VIEW_ALLOWED, true);
