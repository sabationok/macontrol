import { Global, Module } from '@nestjs/common';
import { NetworksListener } from './listeners/networks.listener';
import { OldAppTrustListener } from './listeners/old-app-trust.listener';
import { NetworksRepository } from './repositories/networks.repository';
import { NetworksService } from './services/networks.service';

/** Реєстр мереж за MAC роутера: дорога мережа, довіра. Глобальний: його читають гард, пристрої, «Трафік», «Web UI», «Стан Mac». */
@Global()
@Module({ providers: [NetworksRepository, NetworksService, NetworksListener, OldAppTrustListener], exports: [NetworksService] })
export class NetworksModule {}
