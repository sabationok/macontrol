import { Global, Module } from '@nestjs/common';
import { LogsModule } from '../logs/logs.module';
import { SettingsModule } from '../settings/settings.module';
import { ProximityView } from './proximity.view';
import { ProximityLocksRepository } from './repositories/proximity-locks.repository';
import { ProximityListener, ProximityService } from './services/proximity';

@Global()
@Module({
  imports: [SettingsModule, LogsModule],
  providers: [ProximityLocksRepository, ProximityService, ProximityListener, ProximityView],
  exports: [ProximityService, ProximityView],
})
export class ProximityModule {}
