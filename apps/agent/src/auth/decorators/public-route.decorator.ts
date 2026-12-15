import { SetMetadata } from '@nestjs/common';

export const PUBLIC_ROUTE = 'publicRoute';
/** Маршрут без токена. */
export const PublicRoute = () => SetMetadata(PUBLIC_ROUTE, true);
