import { Global, Module } from '@nestjs/common';
import { NetworksListener } from './listeners/networks.listener';
import { TrafficListener } from './listeners/traffic.listener';
import { NetworksRepository } from './repositories/networks.repository';
import { NetworksService } from './services/networks.service';
import { TrafficAppLimitsRepository } from './repositories/traffic-app-limits.repository';
import { TrafficLimitsService } from './services/traffic-limits.service';
import { TrafficService } from './services/traffic.service';

/** Дані «Трафіку»: лічильник програм, ліміти й реєстр мереж. Сторінки й дії (`TrafficMacModule`, `TrafficBot`) — у ModulesModule. */
@Global()
@Module({
  providers: [
    NetworksRepository,
    NetworksService,
    NetworksListener,
    TrafficAppLimitsRepository,
    TrafficService,
    TrafficLimitsService,
    TrafficListener,
  ],
  exports: [TrafficService, TrafficLimitsService, NetworksService],
})
export class TrafficModule {}
