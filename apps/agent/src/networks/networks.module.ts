import { Global, Module } from '@nestjs/common';
import { NetworksListener } from './listeners/networks.listener';
import { NetworksRepository } from './repositories/networks.repository';
import { NetworksService } from './services/networks.service';

/** Реєстр мереж за MAC роутера. Глобальний: його читають «Трафік» (дорога мережа) і сторінки мереж. */
@Global()
@Module({ providers: [NetworksRepository, NetworksService, NetworksListener], exports: [NetworksService] })
export class NetworksModule {}
