import { DiscoveryService } from '@nestjs/core';
import type { ConnectionProviderDeclaration } from '../types/connection-provider.types';

export interface ConnectionProviderManifest {
  declaration(): ConnectionProviderDeclaration;
}

export const ConnectionProvider = DiscoveryService.createDecorator();
