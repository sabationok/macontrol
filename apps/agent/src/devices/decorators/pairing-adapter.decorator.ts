import { DiscoveryService } from '@nestjs/core';

/** Позначка провайдера підтвердження сполучення: сервіс сполучення читає їх через DiscoveryService. */
export const PairingConfirmAdapter = DiscoveryService.createDecorator();
