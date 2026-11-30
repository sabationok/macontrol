import { Global, Module } from '@nestjs/common';
import { LogsModule } from '../logs/logs.module';
import { SettingsModule } from '../settings/settings.module';
import { ProximityLocksRepository } from './repositories/proximity-locks.repository';
import { ProximityListener, ProximityService } from './services/proximity';

@Global()
@Module({
  imports: [SettingsModule, LogsModule],
  providers: [ProximityLocksRepository, ProximityService, ProximityListener],
  exports: [ProximityService],
})
export class ProximityModule {}
