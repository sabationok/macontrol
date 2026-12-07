import { Global, Module } from '@nestjs/common';
import { TrafficListener } from './listeners/traffic.listener';
import { TrafficAppLimitsRepository } from './repositories/traffic-app-limits.repository';
import { TrafficLimitsService } from './services/traffic-limits.service';
import { TrafficService } from './services/traffic.service';

/** Дані «Трафіку»: лічильник програм, ліміти. Сторінки й дії (`TrafficMacModule`, `TrafficBot`) — у ModulesModule. */
@Global()
@Module({
  providers: [TrafficAppLimitsRepository, TrafficService, TrafficLimitsService, TrafficListener],
  exports: [TrafficService, TrafficLimitsService],
})
export class TrafficModule {}
