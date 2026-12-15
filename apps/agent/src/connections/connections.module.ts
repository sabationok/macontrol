import { Global, Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { CloudflareModule } from './cloudflare/cloudflare.module';
import { ConnectionsRegistry } from './services/connections-registry.service';

/** Реєстр провайдерів з'єднань. Глобальний: читає декларації модулів провайдерів. */
@Global()
@Module({ imports: [DiscoveryModule, CloudflareModule], providers: [ConnectionsRegistry], exports: [ConnectionsRegistry] })
export class ConnectionsModule {}
